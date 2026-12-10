import type { CarCatalogPreference } from '@/types';
import type { CatalogSection } from '@/types/catalog/catalog';

export function publishedModificationHref(preference: CarCatalogPreference, selected: boolean, section: CatalogSection = 'parts') {
    const { brandSlug, modelSlug, modificationId } = preference;
    const route = '/wrkspacr/catalog/' + encodeURIComponent(brandSlug) + '/' + encodeURIComponent(modelSlug)
        + '/published/' + encodeURIComponent(modificationId);
    const query = new URLSearchParams();
    if (selected) query.set('mode', 'selected');
    if (section === 'fluids') query.set('section', section);
    return query.size ? route + '?' + query : route;
}
