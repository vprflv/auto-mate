// features/catalog/lib/saveToPersonalCatalog.ts
import { CarPartItem, CarParts, PartCategory } from '@/types';
import {CatalogArticle} from "@/types/catalog/catalog";
import {CarFluidItem, CarFluids, CarFluidSection, FluidCategory} from "@/types/oil";
import {PartInstallation} from "@/types/partInstallation";
import {normalizeArticle} from "@/features/admin/lib/system-store/normalizeArticle";


import { getGarageCars, saveGarageCars } from '@/features/garage/add/lib/storage';
import { getRootSection } from '@/features/garage/lib/personalCatalogSections';
import { createClientId } from '@/lib/createClientId';

/**
 * Простое определение категории по названию узла / детали
 * (потом можно сделать умнее)
 */
export function detectCategory(article: CatalogArticle, nodeName?: string): PartCategory {
    const text = `${article.name} ${nodeName || ''} ${article.oem}`.toLowerCase();

    // Тормоза
    if (
        text.includes('тормоз') ||
        text.includes('колодк') ||
        text.includes('диск торм') ||
        text.includes('суппорт') ||
        text.includes('тормозной') ||
        text.includes('abs') ||
        text.includes('барабан')
    ) {
        return 'brakes';
    }

    // Фильтры
    if (
        text.includes('фильтр') ||
        text.includes('filter') ||
        text.includes('масляный') ||
        text.includes('воздушный') ||
        text.includes('салонный') ||
        text.includes('топливный фильтр')
    ) {
        return 'filters';
    }

    // Подвеска
    if (
        text.includes('амортизатор') ||
        text.includes('стойка') ||
        text.includes('пружина') ||
        text.includes('рычаг') ||
        text.includes('сайлент') ||
        text.includes('шаровая') ||
        text.includes('подвеск') ||
        text.includes('стабилизатор') ||
        text.includes('втулка') ||
        text.includes('опора')
    ) {
        return 'suspension';
    }

    // Двигатель
    if (
        text.includes('грм') ||
        text.includes('ремень') ||
        text.includes('цепь') ||
        text.includes('поршень') ||
        text.includes('клапан') ||
        text.includes('прокладк') ||
        text.includes('двигател') ||
        text.includes('гбц') ||
        text.includes('маслосъём') ||
        text.includes('натяжитель') ||
        text.includes('ролик')
    ) {
        return 'engine';
    }

    // Трансмиссия
    if (
        text.includes('коробк') ||
        text.includes('сцеплен') ||
        text.includes('трансмисс') ||
        text.includes('шрус') ||
        text.includes('привод') ||
        text.includes('дифференциал') ||
        text.includes('мкпп') ||
        text.includes('акпп')
    ) {
        return 'transmission';
    }

    // Электрика
    if (
        text.includes('датчик') ||
        text.includes('генератор') ||
        text.includes('стартер') ||
        text.includes('провод') ||
        text.includes('катушка') ||
        text.includes('свеча') ||
        text.includes('реле') ||
        text.includes('блок управления') ||
        text.includes('электри')
    ) {
        return 'electrical';
    }

    // Кузов
    if (
        text.includes('бампер') ||
        text.includes('крыло') ||
        text.includes('дверь') ||
        text.includes('капот') ||
        text.includes('зеркало') ||
        text.includes('фара') ||
        text.includes('фонарь') ||
        text.includes('кузов') ||
        text.includes('решетка')
    ) {
        return 'body';
    }

    // Расходники / ТО
    if (
        text.includes('масло') ||
        text.includes('антифриз') ||
        text.includes('жидкость') ||
        text.includes('свеча зажигания') ||
        text.includes('щётк') ||
        text.includes('дворник')
    ) {
        return 'maintenance';
    }

    return 'other';
}

/**
 * Преобразуем артикул из API-каталога в элемент личного каталога
 */
export function catalogArticleToCarPart(
    article: CatalogArticle,
    options?: {
        category?: PartCategory;
        subcategory?: string;
        assembly?: string;
        nodeName?: string;
        installation?: PartInstallation;
    }
): CarPartItem {
    const category =
        options?.category || detectCategory(article, options?.nodeName);

    return {
        id: createClientId(),
        category,
        subcategory: options?.subcategory || 'other',
        assembly: options?.assembly,
        name: article.name,
        brand: article.brand,
        oemNumber: article.oem,
        quantity: article.quantity || 1,
        notes: article.note,
        axle: options?.installation?.axle,
        side: options?.installation?.side,
    };
}

export function matchesPersonalPart(
    item: Pick<CarPartItem, 'brand' | 'oemNumber'>,
    article: Pick<CatalogArticle, 'brand' | 'oem'>
): boolean {
    const number = normalizeArticle(article.oem);
    const normalizeBrand = (value?: string) =>
        (value ?? '').trim().replace(/\s+/g, ' ').toLowerCase();

    return Boolean(number) &&
        normalizeArticle(item.oemNumber) === number &&
        normalizeBrand(item.brand) === normalizeBrand(article.brand);
}

/**
 * Сохраняем запчасть в личный каталог машины
 *

 */
export function saveArticleToPersonalCatalog(
    carId: string,
    article: CatalogArticle,
    options?: {
        category?: PartCategory;
        subcategory?: string;
        assembly?: string;
        nodeName?: string;
        installation?: PartInstallation;
    }
): { success: boolean; message: string } {

    try {

        const cars = getGarageCars();
        const carIndex = cars.findIndex((c) => c.id === carId);

        if (carIndex === -1) {
            return { success: false, message: 'Машина не найдена' };
        }

        const car = cars[carIndex];
        const currentItems = car.partsCatalog?.items || [];

        // Проверяем, нет ли уже такого артикула
        const alreadyExists = currentItems.some(
            item => matchesPersonalPart(item, article)
        );

        if (alreadyExists) {
            return {
                success: false,
                message: 'Эта запчасть уже есть в вашем каталоге',
            };
        }

        const newItem = catalogArticleToCarPart(article, options);

        const updatedParts: CarParts = {
            ...car.partsCatalog,
            items: [...currentItems, newItem],
        };

        cars[carIndex] = {
            ...car,
            partsCatalog: updatedParts,
            updatedAt: new Date().toISOString(),
        };

        saveGarageCars(cars);

        return {
            success: true,
            message: `«${article.name}» добавлена в ваш каталог`,
        };
    } catch (e) {
        console.error(e);
        return { success: false, message: 'Ошибка при сохранении' };
    }
}

export function removeArticleFromPersonalCatalog(
    carId: string,
    article: Pick<CatalogArticle, 'brand' | 'oem'>
): { success: boolean; message: string } {
    try {
        const cars = getGarageCars();
        const carIndex = cars.findIndex((c) => c.id === carId);

        if (carIndex === -1) {
            return { success: false, message: 'Машина не найдена' };
        }

        const car = cars[carIndex];
        const currentItems = car.partsCatalog?.items || [];
        const nextItems = currentItems.filter(
            item => !matchesPersonalPart(item, article)
        );

        if (nextItems.length === currentItems.length) {
            return { success: false, message: 'Запчасть не найдена в каталоге' };
        }

        cars[carIndex] = {
            ...car,
            partsCatalog: { ...car.partsCatalog, items: nextItems },
            updatedAt: new Date().toISOString(),
        };

        saveGarageCars(cars);

        return { success: true, message: 'Запчасть убрана из вашего каталога' };
    } catch (e) {
        console.error(e);
        return { success: false, message: 'Ошибка при удалении' };
    }
}

const FLUID_NODE_TO_CATEGORY: Record<string, FluidCategory> = {
    'fluids-engine': 'engineOil',
    'fluids-gearbox': 'gearboxOil',
    'fluids-transfer': 'transferCaseOil',
    'fluids-diff': 'differentialOil',
    'fluids-coolant': 'coolant',
    'fluids-brake': 'brakeFluid',
    'fluids-psf': 'powerSteeringFluid',
};

export function isFluidArticle(article: CatalogArticle) {
    return article.nodeId.startsWith('fluids');
}

export function getFluidCategoryForArticle(article: CatalogArticle): FluidCategory {
    const nodeIds = [article.nodeId, ...(article.nodeIds ?? [])];
    for (const nodeId of nodeIds) {
        const direct = FLUID_NODE_TO_CATEGORY[nodeId];
        if (direct) return direct;
        const prefixed = Object.entries(FLUID_NODE_TO_CATEGORY)
            .find(([key]) => nodeId.startsWith(`${key}-`));
        if (prefixed) return prefixed[1];
    }
    return 'otherFluid';
}

export function catalogArticleToFluid(article: CatalogArticle): CarFluidItem {
    return {
        id: createClientId(),
        category: FLUID_NODE_TO_CATEGORY[article.nodeId] || 'otherFluid',
        name: article.name,
        brand: article.brand,
        oemNumber: article.oem || undefined,
        spec: article.oem,
        notes: article.note,
    };
}

export function saveFluidToPersonalCatalog(
    carId: string,
    article: CatalogArticle,
    options?: {
        sectionId?: string;
        sections?: CarFluidSection[];
    },
): { success: boolean; message: string } {
    try {
        const cars = getGarageCars();
        const carIndex = cars.findIndex((c) => c.id === carId);

        if (carIndex === -1) {
            return { success: false, message: 'Машина не найдена' };
        }

        const car = cars[carIndex];
        const currentItems = car.fluids?.items || [];

        const alreadyExists = currentItems.some(
            (item) => item.spec?.toLowerCase() === article.oem.toLowerCase()
        );

        if (alreadyExists) {
            return {
                success: false,
                message: 'Эта жидкость уже есть в вашем каталоге',
            };
        }

        const fluid = catalogArticleToFluid(article);
        let savedFluid: CarFluidItem = fluid;

        if (options?.sectionId && options.sections) {
            const target = options.sections.find(section => section.id === options.sectionId);
            if (!target) {
                return { success: false, message: 'Раздел больше недоступен. Выберите другой.' };
            }
            const root = getRootSection(options.sections, target.id);
            savedFluid = {
                ...fluid,
                sectionId: target.id,
                category: root?.sourceKey || root?.id || fluid.category,
                categoryLabel: root?.name || target.name,
            };
        }

        const updatedFluids: CarFluids = {
            ...car.fluids,
            ...(options?.sections ? { sections: options.sections } : {}),
            items: [...currentItems, savedFluid],
        };

        cars[carIndex] = {
            ...car,
            fluids: updatedFluids,
            updatedAt: new Date().toISOString(),
        };

        saveGarageCars(cars);

        return {
            success: true,
            message: `«${article.name}» добавлена в масла`,
        };
    } catch (e) {
        console.error(e);
        return { success: false, message: 'Ошибка при сохранении' };
    }
}

export function removeFluidFromPersonalCatalog(
    carId: string,
    oem: string
): { success: boolean; message: string } {
    try {
        const cars = getGarageCars();
        const carIndex = cars.findIndex((c) => c.id === carId);

        if (carIndex === -1) {
            return { success: false, message: 'Машина не найдена' };
        }

        const car = cars[carIndex];
        const currentItems = car.fluids?.items || [];
        const nextItems = currentItems.filter(
            (item) => item.spec?.toLowerCase() !== oem.toLowerCase()
        );

        if (nextItems.length === currentItems.length) {
            return { success: false, message: 'Жидкость не найдена в каталоге' };
        }

        cars[carIndex] = {
            ...car,
            fluids: { ...car.fluids, items: nextItems },
            updatedAt: new Date().toISOString(),
        };

        saveGarageCars(cars);

        return { success: true, message: 'Жидкость убрана из вашего каталога' };
    } catch (e) {
        console.error(e);
        return { success: false, message: 'Ошибка при удалении' };
    }
}
