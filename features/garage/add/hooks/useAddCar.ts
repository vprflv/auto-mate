'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import type { Car, ManualCarForm } from '@/types';
import {
    createEmptyManualForm,
    getManualFormError,
    isEngineDisplacementInput,
    mapManualFormToCar
} from "@/features/garage/add/lib/manualForm";
import { findCatalogVinMatches, findCatalogVinSuggestions, hasCatalogVinException, type CatalogVinMatch } from '@/features/garage/add/lib/catalogVinRules';
import { isUsableCatalogModel, isUsableCatalogModification } from '@/features/garage/add/lib/catalogDecoderRecords';
import { getIdentifierCyrillicWarning, isValidVin, normalizeIdentifierLetters, normalizeVin } from "@/features/garage/add/lib/config/vin";
import { getBelgeeS50TransmissionChoices, getGeelyEmgrandSs11VinMatches, isBelgeeS50SharedVin, isGeelyEmgrandSs11Model } from '@/features/garage/add/lib/belgeeS50Vin';
import { addCarToGarage, flushGarageChanges } from '@/features/garage/add/lib/storage';
import { createClientId } from '@/lib/createClientId';
import { captureInitialPartCategories } from '@/features/garage/lib/getCategories';
import { findCatalogFrameMatches, getFrameCode, isCompactFrameCandidate, normalizeFrameNumber, splitVehicleIdentifier } from '../lib/catalogFrameRules';
import { getLocalVinVersionHint, type VinVersionHint } from '../lib/vinVersionHint';
import { accountLookupLimit, guestLookupLimit, lookupLimitMessage, lookupWindowMs } from '../lib/lookupPolicy';
import { consumeBrowserQuota } from '@/features/garage/lib/browserQuota';
import { getGarageAccountId } from '@/features/garage/lib/accountGarage';

class IdentifierLookupLimitError extends Error {}

// Импортируем глобальный стор админки
import { systemStore } from '@/features/admin/lib/systemStore';
import type { StoredMasterModel } from '@/features/admin/lib/system-store/types';
import { getCarReviewSpecs } from '@/features/admin/lib/system-store/carCatalogReview';
import { effectiveCatalogModels, hasPublishedModification, loadPublishedCatalogIndex, loadVehicleCatalogIndex, lookupPublishedFrame, matchPublishedFrame } from '@/features/catalog/lib/publishedCatalogClient';
import { storedCatalogTarget, type ArchiveCatalogMatch } from '@/features/catalog/lib/publishedCatalogTypes';
import { catalogPreferenceFor, resolveCatalogPreference } from '@/features/catalog/lib/catalogVehicleSelection';
import { carCatalogYearApprovalVersion, findVinMatchFacelift, getCatalogProductionYears, linkMatchingCatalogModification, matchesVehicleDetails, modificationValues, resolveCarCatalogIdentity } from '@/features/catalog/lib/carCatalogIdentity';

async function requestVinMatches(vin: string, localModels: StoredMasterModel[], models: StoredMasterModel[], signal: AbortSignal): Promise<{
    matches: CatalogVinMatch[];
    archiveMatches?: ArchiveCatalogMatch[];
    hint?: VinVersionHint;
}> {
    const masterModels = localModels.filter(isUsableCatalogModel).map(model => ({
        brandSlug: model.brandSlug,
        brandName: model.brandName,
        modelSlug: model.modelSlug,
        modelName: model.modelName,
        verified: model.verified,
        modifications: model.modifications.filter(isUsableCatalogModification)
            .map(modification => ({
                id: modification.id,
                name: modification.name,
                attributes: modification.attributes,
                vinRules: modification.vinRules,
                vinExceptions: hasCatalogVinException(modification, vin) ? [vin] : undefined,
            }))
            .filter(modification => modification.vinRules?.length || modification.vinExceptions?.length),
    })).filter(model => model.modifications.length > 0);

    try {
        const response = await fetch('/api/vin/decode', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ vin, masterModels }),
            signal,
        });
        if (response.status === 429) throw new IdentifierLookupLimitError(lookupLimitMessage);
        if (!response.ok) throw new Error('VIN decoder unavailable');

        const result: {
            matches: Array<{ brandSlug: string; modelSlug: string; modificationId: string; modelYear?: number; specificity: number }>;
            hint?: VinVersionHint;
            archiveMatches?: ArchiveCatalogMatch[];
        } =
            await response.json();
        const matches = models.filter(isUsableCatalogModel).flatMap(model =>
            model.modifications.filter(isUsableCatalogModification).flatMap(modification => {
                const match = result.matches.find(candidate =>
                    candidate.brandSlug === model.brandSlug &&
                    candidate.modelSlug === model.modelSlug &&
                    candidate.modificationId === modification.id
                );
                return match ? [{ model, modification, modelYear: match.modelYear, specificity: match.specificity }] : [];
            })
        );
        matches.sort((first, second) => second.specificity - first.specificity);
        return { matches, archiveMatches: result.archiveMatches,
            hint: matches.length ? undefined : result.hint ?? getLocalVinVersionHint(vin) };
    } catch (error) {
        if (signal.aborted || error instanceof IdentifierLookupLimitError) throw error;
        const matches = findCatalogVinMatches(vin, localModels);
        return { matches, hint: matches.length ? undefined : getLocalVinVersionHint(vin) };
    }
}

export function useAddCar() {
    const router = useRouter();
    const savingManualCar = useRef(false);
    const lastFrameLookup = useRef('');
    const vinRequest = useRef<AbortController | null>(null);
    const archiveSelection = useRef<ReturnType<typeof resolveCatalogPreference>>(undefined);
    const [isDecoding, setIsDecoding] = useState(false);

    useEffect(() => () => vinRequest.current?.abort(), []);

    const [vin, setVin] = useState('');
    const [correctedVin, setCorrectedVin] = useState<string>();
    const [vinMatches, setVinMatches] = useState<ReturnType<typeof findCatalogVinMatches>>([]);
    const [archiveSearch, setArchiveSearch] = useState<{ identifier: string; matches: ArchiveCatalogMatch[] }>();
    const [sharedSs11Options, setSharedSs11Options] = useState<{
        belgee: ReturnType<typeof getBelgeeS50TransmissionChoices>;
        geely: CatalogVinMatch[];
    } | null>(null);
    const [error, setError] = useState('');
    const [catalogPicker, setCatalogPicker] = useState<{
        models: StoredMasterModel[];
        reason: 'no-match' | 'unavailable' | 'skip';
        identifier?: 'frame' | 'vin';
        hint?: VinVersionHint;
    } | null>(null);
    const [manualMode, setManualMode] = useState(false);
    const [manualForm, setManualForm] = useState<ManualCarForm>(
        createEmptyManualForm()
    );

    const [matchedVin, setMatchedVin] = useState(false);
    const [explicitSelection, setExplicitSelection] = useState('');

    const cancelVinRequest = () => {
        setArchiveSearch(undefined);
        vinRequest.current?.abort();
        vinRequest.current = null;
        setIsDecoding(false);
    };

    const openManualForm = (form: ManualCarForm, fromVinMatch = false) => {
        cancelVinRequest();
        archiveSelection.current = undefined;
        lastFrameLookup.current = normalizeFrameNumber(form.frameNumber);
        setCatalogPicker(null);
        setManualForm(form);
        setExplicitSelection('');
        setVinMatches([]);
        setSharedSs11Options(null);
        setMatchedVin(fromVinMatch);
        setManualMode(true);
        setError('');
    };

    const openCatalogModification = (
        { model, modification, modelYear }: CatalogVinMatch,
        checkedVin: string,
        fromVinMatch: boolean,
        frameNumber = manualMode ? manualForm.frameNumber : '',
        frameCode = '',
        userSelected = false,
    ) => {
        const { start, end } = getCatalogProductionYears(modification);
        const suggestedYear = modelYear ?? (start === end ? start : undefined);
        const values = modificationValues(modification, findVinMatchFacelift(model, modification, modelYear));
        const reported = userSelected && manualMode ? Object.fromEntries(
            (Object.keys(values) as (keyof typeof values)[]).flatMap(field => manualForm[field]?.trim() ? [[field, manualForm[field]]] : [])
        ) : {};
        openManualForm({
            ...createEmptyManualForm(checkedVin, frameNumber),
            ...values,
            ...reported,
            year: userSelected && manualMode && manualForm.year ? manualForm.year : suggestedYear?.toString() ?? '',
            make: userSelected && manualMode && manualForm.make ? manualForm.make : model.brandName,
            model: userSelected && manualMode && manualForm.model ? manualForm.model : model.modelName,
            bodyCode: (userSelected && manualMode ? manualForm.bodyCode : '') || modification.attributes?.bodyCode || frameCode,
            catalogBrandSlug: model.brandSlug,
            catalogModelSlug: model.modelSlug,
            catalogModificationId: modification.id,
            modificationName: modification.name,
        }, fromVinMatch);
        if (userSelected) setExplicitSelection(modification.id);
    };

    const chooseVinMatch = (match: CatalogVinMatch, checkedVin = normalizeVin(vin), userSelected = false) =>
        openCatalogModification(match, checkedVin, true, '', undefined, userSelected);

    const chooseCatalogModification = (match: CatalogVinMatch) => {
        const identifier = splitVehicleIdentifier(vin, systemStore.getState().masterModels);
        openCatalogModification(match, identifier.vin, false, identifier.frameNumber, identifier.frameCode ?? getFrameCode(identifier.frameNumber), true);
    };

    const chooseLookupMatch = (match: CatalogVinMatch) => {
        if (isValidVin(vin)) chooseVinMatch(match, normalizeVin(vin), true);
        else chooseCatalogModification(match);
    };

    const resolveArchiveMatch = async (
        identifier: string, match: ArchiveCatalogMatch, confirmed: boolean, signal: AbortSignal,
    ) => {
        try {
            const response = await fetch('/api/catalog/archive/resolve', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    identifier,
                    target: { brandSlug: match.brandSlug, modelSlug: match.modelSlug, modificationId: match.modificationId },
                    confirmed,
                }),
                signal,
            });
            const result = await response.json() as { match?: ArchiveCatalogMatch; message?: string };
            if (!response.ok || !result.match) throw new Error(result.message || 'Не удалось добавить модификацию из архива.');

            const index = await loadVehicleCatalogIndex(result.match, signal);
            const choice = resolveCatalogPreference(result.match, index.models);
            if (signal.aborted) return;
            if (!choice) throw new Error('Модификация временно недоступна. Повторите поиск.');
            const matched = { ...choice, modelYear: result.match.modelYear };
            const { vin: checkedVin, frameNumber, frameCode } = splitVehicleIdentifier(identifier, index.models);
            if (checkedVin) chooseVinMatch(matched, checkedVin, confirmed);
            else openCatalogModification(matched, '', false, frameNumber, frameCode ?? getFrameCode(frameNumber), confirmed);
            archiveSelection.current = choice;
        } catch (error) {
            if (!signal.aborted) setError(error instanceof Error ? error.message : 'Не удалось добавить модификацию из архива.');
        }
    };

    const handleArchiveMatches = async (identifier: string, matches: ArchiveCatalogMatch[], signal: AbortSignal) => {
        setArchiveSearch({ identifier, matches });
        if (matches.length === 1 && !matches[0].requiresConfirmation && getGarageAccountId()) {
            await resolveArchiveMatch(identifier, matches[0], false, signal);
        }
    };

    const chooseArchiveMatch = async (match: ArchiveCatalogMatch) => {
        if (!archiveSearch || vinRequest.current) return;
        const request = new AbortController();
        vinRequest.current = request;
        setError('');
        setIsDecoding(true);
        try {
            await resolveArchiveMatch(archiveSearch.identifier, match, true, request.signal);
        } finally {
            if (vinRequest.current === request) {
                vinRequest.current = null;
                setIsDecoding(false);
            }
        }
    };

    const openCatalogPicker = (
        reason: NonNullable<typeof catalogPicker>['reason'] = 'skip',
        models = effectiveCatalogModels(systemStore.getState().masterModels),
        hint?: VinVersionHint,
        identifier?: 'frame' | 'vin',
    ) => {
        cancelVinRequest();
        setError('');
        const picker = (currentModels: StoredMasterModel[]) => ({
            reason, models: currentModels.filter(isUsableCatalogModel).map(model => ({
                ...model, modifications: model.modifications.filter(isUsableCatalogModification),
            })).filter(model => model.modifications.length > 0), hint, identifier,
        });
        const initial = picker(models);
        setCatalogPicker(initial);
        if (reason === 'skip') void loadPublishedCatalogIndex().then(() => {
            setCatalogPicker(current => current === initial
                ? picker(effectiveCatalogModels(systemStore.getState().masterModels)) : current);
        });
    };

    const cancelManualMode = () => {
        cancelVinRequest();
        setVinMatches([]);
        setSharedSs11Options(null);
        setManualMode(false);
        setMatchedVin(false);
        setError('');
        setExplicitSelection('');
        setManualForm(createEmptyManualForm());
    };

    const updateVin = (value: string) => {
        cancelVinRequest();
        setVin(value);
        setCorrectedVin(undefined);
        setCatalogPicker(null);
        setVinMatches([]);
        setSharedSs11Options(null);
        setError('');
    };

    const allowIdentifierLookup = () => {
        const accountId = getGarageAccountId();
        const allowed = consumeBrowserQuota(`vehicle-lookup:${accountId ?? 'guest'}`, accountId ? accountLookupLimit : guestLookupLimit, lookupWindowMs);
        if (!allowed) setError(lookupLimitMessage);
        return allowed;
    };

    const lookupVin = async (cleanVin: string) => {
        if (!isValidVin(cleanVin)) {
            setError('Введите VIN из 17 цифр и латинских букв. Буквы I, O и Q в VIN не используются.');
            return;
        }

        if (!allowIdentifierLookup()) return;
        const request = new AbortController();
        vinRequest.current = request;
        setIsDecoding(true);

        try {
            await loadPublishedCatalogIndex();
            if (request.signal.aborted) return;
            const local = systemStore.getState().masterModels;
            const models = effectiveCatalogModels(local);
            const isBelgee = isBelgeeS50SharedVin(cleanVin);
            const { matches, hint, archiveMatches: archived } = await requestVinMatches(cleanVin, local, models, request.signal);
            if (request.signal.aborted) return;
            if (matches.length === 1) {
                chooseVinMatch(matches[0], cleanVin);
            } else if (matches.length > 1) {
                setVinMatches(matches);
            } else if (archived?.length) {
                await handleArchiveMatches(cleanVin, archived, request.signal);
            } else if (isBelgee) {
                setSharedSs11Options({
                    belgee: getBelgeeS50TransmissionChoices(models),
                    geely: getGeelyEmgrandSs11VinMatches(models),
                });
            } else {
                const suggestions = hint ? [] : findCatalogVinSuggestions(cleanVin, local);
                if (suggestions.length) setVinMatches(suggestions);
                else if (hint || !manualMode) openCatalogPicker('no-match', models, hint);
                else setError('VIN не распознан. Выберите модификацию или продолжите заполнение.');
            }
        } catch (error) {
            if (!request.signal.aborted) {
                if (error instanceof IdentifierLookupLimitError) setError(error.message);
                else if (manualMode) setError('Не удалось проверить VIN. Можно продолжить заполнение.');
                else openCatalogPicker('unavailable', []);
            }
        } finally {
            if (vinRequest.current === request) {
                vinRequest.current = null;
                setIsDecoding(false);
            }
        }
    };

    const lookupFrame = async (value: string, beforeMatch?: (frameNumber: string) => void) => {
        if (!allowIdentifierLookup()) return;
        const request = new AbortController();
        vinRequest.current = request;
        setIsDecoding(true);
        try {
            await loadPublishedCatalogIndex();
            if (request.signal.aborted) return;
            const local = systemStore.getState().masterModels;
            const models = effectiveCatalogModels(local);
            const remote = await lookupPublishedFrame(value, request.signal).catch(() => undefined);
            if (request.signal.aborted) return;
            if (remote === 'limited') {
                setError(lookupLimitMessage);
                return;
            }
            const localIdentifier = splitVehicleIdentifier(value, local);
            const identifier = remote?.identifier.frameNumber ? remote.identifier
                : localIdentifier.frameNumber || localIdentifier.frameCode ? localIdentifier : remote?.identifier ?? localIdentifier;
            if (!identifier.frameNumber && !identifier.frameCode) {
                setError('Введите VIN из 17 символов, номер кузова с дефисом (GD1-1234567) или код кузова (GD1).');
                return;
            }
            beforeMatch?.(identifier.frameNumber);
            if (remote?.archiveMatches?.length) {
                await handleArchiveMatches(remote.identifier.frameNumber || remote.identifier.frameCode || value,
                    remote.archiveMatches, request.signal);
                return;
            }

            const matches = [
                ...(remote ? matchPublishedFrame(remote, models) : []),
                ...findCatalogFrameMatches(identifier.frameNumber || identifier.frameCode || '', local)
                    .filter(match => !remote || !hasPublishedModification(catalogPreferenceFor(match))),
            ];
            const specific = matches.filter(match => !match.requiresConfirmation);
            if (specific.length === 1) openCatalogModification(specific[0], '', false, identifier.frameNumber, getFrameCode(identifier.frameNumber));
            else if (matches.length) setVinMatches(matches);
            else if (manualMode) setError('Номер кузова не распознан. Выберите модификацию или продолжите заполнение.');
            else openCatalogPicker('no-match', models, undefined, 'frame');
        } catch {
            if (request.signal.aborted) return;
            if (manualMode) setError('Не удалось проверить номер кузова. Можно продолжить заполнение.');
            else openCatalogPicker('unavailable', [], undefined, 'frame');
        } finally {
            if (vinRequest.current === request) {
                vinRequest.current = null;
                setIsDecoding(false);
            }
        }
    };

    const decodeIdentifier = (event: React.FormEvent) => {
        event.preventDefault();
        cancelVinRequest();
        setError('');
        setVinMatches([]);
        setSharedSs11Options(null);
        const cyrillicWarning = getIdentifierCyrillicWarning(vin);
        if (cyrillicWarning) {
            setError(cyrillicWarning);
            return;
        }
        if (isValidVin(vin)) {
            const normalized = normalizeVin(vin);
            setCorrectedVin(normalizeIdentifierLetters(vin).replace(/\s+/g, '') !== normalized ? normalized : undefined);
            return lookupVin(normalized);
        }
        setCorrectedVin(undefined);

        lookupFrame(vin);
    };

    const enableManualMode = (model?: StoredMasterModel) => {
        const identifier = splitVehicleIdentifier(vin, systemStore.getState().masterModels);
        openManualForm({
            ...createEmptyManualForm(identifier.vin, identifier.frameNumber),
            bodyCode: identifier.frameCode ?? getFrameCode(identifier.frameNumber) ?? '',
            make: model?.brandName ?? '',
            model: model?.modelName ?? '',
        });
    };

    const enterBelgeeManually = (transmission = '') => {
        openManualForm({
            ...createEmptyManualForm(normalizeVin(vin)),
            make: 'Belgee',
            model: 'S50',
            displacementL: '1.5',
            transmission,
        });
    };

    const enterGeelyManually = () => {
        const knownModels = systemStore.getState().masterModels.filter(model =>
            model.verified && isGeelyEmgrandSs11Model(model.brandName, model.modelName)
        );
        const model = knownModels.length === 1 ? knownModels[0] : undefined;
        openManualForm({
            ...createEmptyManualForm(normalizeVin(vin)),
            make: model?.brandName ?? 'Geely',
            model: model?.modelName ?? 'Emgrand IV (SS11)',
            displacementL: '1.5',
        });
    };

    const updateManualIdentifier = (value: string) => {
        const checkedVin = isValidVin(value) ? normalizeVin(value) : '';
        const frameNumber = !checkedVin && (value.includes('-') || isCompactFrameCandidate(value)) ? value : '';
        const draftVin = frameNumber ? '' : checkedVin || value;
        const correction = checkedVin && checkedVin !== value ? checkedVin : undefined;
        if (draftVin === manualForm.vin && frameNumber === manualForm.frameNumber) {
            if (correction) setCorrectedVin(correction);
            return;
        }

        updateVin(checkedVin || value);
        archiveSelection.current = undefined;
        lastFrameLookup.current = '';
        setMatchedVin(false);
        setManualForm(previous => ({
            ...previous,
            vin: draftVin,
            frameNumber,
            ...(checkedVin ? { catalogModificationId: '', modificationName: '' } : {}),
        }));

        if (checkedVin) {
            setExplicitSelection('');
            setCorrectedVin(correction);
            void lookupVin(checkedVin);
        }
    };

    const updateManualField = (field: keyof ManualCarForm, value: string) => {
        if (field === 'displacementL' && !isEngineDisplacementInput(value)) return;

        if (field === 'catalogModificationId') setExplicitSelection(value);
        setManualForm(prev => ({
            ...prev,
            ...(['make', 'model', 'bodyCode', 'engine', 'transmission', 'driveType',
                'trim', 'displacementL', 'fuel', 'bodyClass'].includes(field) &&
                prev[field] !== value
                ? { catalogModificationId: '', modificationName: '' }
                : {}),
            [field]: value,
        }));
    };

    const commitManualFrame = (): boolean => {
        if (vinRequest.current) return true;

        const value = manualForm.frameNumber;
        if (!value.trim() || getIdentifierCyrillicWarning(value)) return false;
        const frame = normalizeFrameNumber(value);
        if (frame === lastFrameLookup.current) return false;
        const identifier = splitVehicleIdentifier(frame, effectiveCatalogModels(systemStore.getState().masterModels));
        if (!identifier.frameNumber && !isCompactFrameCandidate(frame)) return false;
        lastFrameLookup.current = frame;

        void lookupFrame(frame, frameNumber => {
            if (!frameNumber) return;
            lastFrameLookup.current = frameNumber;
            setVin(frameNumber);
            setCorrectedVin(undefined);
            setCatalogPicker(null);
            setVinMatches([]);
            setSharedSs11Options(null);
            setExplicitSelection('');
            setMatchedVin(false);
            setManualForm(previous => ({
                ...previous,
                vin: '',
                frameNumber,
                bodyCode: getFrameCode(frameNumber) ?? previous.bodyCode,
                catalogModificationId: '',
                modificationName: '',
            }));
        });
        return true;
    };

    const saveManualCar = async () => {
        if (savingManualCar.current || vinRequest.current) return;
        if (commitManualFrame()) return;
        setError('');

        const validationError = getManualFormError(manualForm);
        if (validationError) {
            setError(validationError);
            return;
        }

        const local = systemStore.getState();
        const found = archiveSelection.current;
        const target = storedCatalogTarget(manualForm);
        const archived = found && target && resolveCatalogPreference(target, [found.model]);
        const localModels = archived ? effectiveCatalogModels(local.masterModels, [archived.model]) : local.masterModels;
        const state = { ...local, masterModels: effectiveCatalogModels(localModels) };
        const enteredCar = {
            ...mapManualFormToCar(manualForm),

            id: createClientId(),

            catalogBrandSlug:
                manualForm.catalogBrandSlug || undefined,

            catalogModelSlug:
                manualForm.catalogModelSlug || undefined,

            catalogModificationId:
                manualForm.catalogModificationId || undefined,

            modificationName:
                manualForm.modificationName || undefined,
        };
        const selectedModel = state.masterModels.find(model =>
            model.brandSlug === enteredCar.catalogBrandSlug && model.modelSlug === enteredCar.catalogModelSlug
        );
        const selectedModification = selectedModel?.modifications?.find(item => item.id === enteredCar.catalogModificationId);
        const usualYearMatch = selectedModification && matchesVehicleDetails(
            selectedModification, String(enteredCar.year), enteredCar.bodyCode ?? '',
        );
        const relaxedYearMatch = selectedModification && matchesVehicleDetails(
            selectedModification, String(enteredCar.year), enteredCar.bodyCode ?? '', { yearTolerance: 1 },
        );
        const needsReview = selectedModification !== undefined && !relaxedYearMatch;
        const selectedCar = relaxedYearMatch && !usualYearMatch
            ? { ...enteredCar, catalogYearApproval: carCatalogYearApprovalVersion(enteredCar) }
            : enteredCar;
        const preference = selectedModel?.verified && selectedModification && explicitSelection === selectedModification.id
            ? catalogPreferenceFor({ model: selectedModel, modification: selectedModification }) : undefined;
        const canLink = selectedModification && !needsReview && resolveCarCatalogIdentity(selectedCar, state.masterModels);
        const candidate: Car = preference ? {
            ...(!canLink ? { ...enteredCar, catalogBrandSlug: undefined, catalogModelSlug: undefined,
                catalogModificationId: undefined, modificationName: undefined } : selectedCar),
            catalogPreference: preference,
        } : needsReview
            ? { ...enteredCar, catalogModificationId: undefined, modificationName: undefined,
                catalogProposedModificationId: selectedModification.id }
            : selectedModification || isBelgeeS50SharedVin(enteredCar.vin)
                ? selectedCar
                : linkMatchingCatalogModification(enteredCar, state.masterModels);

        const savedCar = candidate.catalogModificationId && !resolveCarCatalogIdentity(candidate, state.masterModels)
            ? { ...candidate, catalogModificationId: undefined, modificationName: undefined,
                catalogProposedModificationId: candidate.catalogModificationId }
            : candidate;

        savingManualCar.current = true;
        const accountId = getGarageAccountId();
        try {
            addCarToGarage({ ...savedCar, initialPartCategories: captureInitialPartCategories(savedCar, state) });
            await flushGarageChanges();
        } catch (error) {
            savingManualCar.current = false;
            setError(error instanceof Error ? error.message : 'Не удалось сохранить автомобиль.');
            return;
        }

        // Account cars are queued in the same PostgreSQL transaction as the garage write.
        if (!accountId) try {
            const currentUser = state.users[0];

            systemStore.addCar({
                userId: currentUser?.id ?? '',
                garageCarId: savedCar.id,
                proposedModificationId: savedCar.catalogProposedModificationId,
                brand: savedCar.make,
                model: savedCar.model,
                year: savedCar.year,
                vin: savedCar.vin,
                mileage: savedCar.currentMileage ?? 0,
                engine: savedCar.engine ?? '',
                displacementL: savedCar.displacementL,
                fuel: savedCar.fuel,
                transmission: savedCar.transmission,
                driveType: savedCar.driveType,
                bodyClass: savedCar.bodyClass,
                color: savedCar.color,
                carSpecs: getCarReviewSpecs(savedCar),
            });
        } catch {
            toast.warning('Автомобиль сохранён. Отправить его на проверку пока не удалось.');
        }
        router.push('/garage');
    };

    return {
        vin,
        correctedVin,
        updateVin,
        isDecoding,
        vinMatches,
        archiveMatches: archiveSearch?.matches ?? [],
        chooseArchiveMatch,
        sharedSs11Options,
        enterGeelyManually,
        enterBelgeeManually,
        chooseLookupMatch,
        chooseCatalogModification,
        catalogPicker,
        openCatalogPicker,
        closeCatalogPicker: () => setCatalogPicker(null),
        error,
        matchedVin,
        manualMode,
        manualForm,
        decodeIdentifier,
        enableManualMode,
        cancelManualMode,
        updateManualField,
        commitManualFrame,
        updateManualIdentifier,
        saveManualCar,
    };
}
