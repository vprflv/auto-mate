const positions = {
    engine: '0% 0%',
    transmission: '50% 0%',
    battery: '100% 0%',
    brakes: '0% 50%',
    suspension: '50% 50%',
    filters: '100% 50%',
    fuel: '0% 100%',
    body: '50% 100%',
    other: '100% 100%',
} as const;

const dedicatedIcons = {
    electrical: '/images/catalog/part-electrical.webp',
    brakeDiscs: '/images/catalog/part-brake-disc.webp',
} as const;

type SectionIcon = keyof typeof positions | keyof typeof dedicatedIcons;

const bySubcategory = new Map<string, SectionIcon>([
    ['pads', 'brakes'], ['discs', 'brakeDiscs'], ['hoses', 'brakes'],
    ['caliperGuides', 'brakes'], ['calipers', 'brakes'], ['drums', 'brakes'],
    ['oil', 'filters'], ['air', 'filters'], ['cabin', 'filters'],
    ['fuel', 'filters'], ['filter', 'filters'], ['transmission', 'transmission'],
    ['sparkPlugs', 'engine'], ['belts', 'engine'], ['gaskets', 'engine'],
    ['sensors', 'electrical'], ['mechatronics', 'transmission'],
    ['shock', 'suspension'], ['arms', 'suspension'], ['bushings', 'suspension'], ['balls', 'suspension'],
    ['wipers', 'body'], ['bulbs', 'electrical'], ['battery', 'battery'], ['electrical', 'electrical'],
    ['mirrors', 'body'], ['optics', 'body'],
]);

const byName: [SectionIcon, RegExp][] = [
    ['filters', /фильтр|filter/iu],
    ['transmission', /трансмисси|коробк|(?:^|[^а-яё])(?:акпп|кпп|мкпп|dsg)(?:$|[^а-яё])|сцеплени|гидротрансформатор|мехатроник|редуктор|раздатк|кардан|gearbox|transmission/iu],
    ['brakeDiscs', /тормозн\p{L}*\s+диск|brake\s+(?:disc|disk|rotor)/iu],
    ['brakes', /тормоз|суппорт|колодк|brake|caliper/iu],
    ['suspension', /подвеск|ходов|амортизатор|сайлентблок|шаровы|стабилизатор|ступиц|пружин|рулев|рычаг|suspension|shock absorber/iu],
    ['battery', /аккумулятор|(?:^|[^а-яё])акб(?:$|[^а-яё])|battery/iu],
    ['electrical', /электрик|электропровод|генератор|стартер|проводк|предохранител|датчик|реле|ламп|electrical|alternator|sensor/iu],
    ['fuel', /топлив|бензонасос|форсунк|(?:^|[^а-яё])тнвд(?:$|[^а-яё])|fuel pump|injector/iu],
    ['engine', /двигател|мотор|гбц|грм|порш|цилиндр|коленвал|распредвал|клапан|прокладк|свеч|приводной ремень|engine|piston/iu],
    ['body', /кузов|бампер|зеркал|дворник|оптик|крыло|капот|стеклопод|стеклоочист|решетк|решётк|фар[аы]|bumper|headlight/iu],
];

export function getPartSectionIcon(name: string, subcategoryId: string, parentName?: string) {
    const parentIcon = parentName && byName.find(([, pattern]) => pattern.test(parentName))?.[0];
    const isDiscInBrakeSection = parentIcon === 'brakes' && /^(?:диск[и]?|discs?|rotors?)$/iu.test(name.trim());
    const matchedIcon = isDiscInBrakeSection ? 'brakeDiscs' : byName.find(([, pattern]) => pattern.test(name))?.[0];
    const icon = matchedIcon ?? bySubcategory.get(subcategoryId) ?? (parentIcon || 'other');

    if (icon === 'electrical' || icon === 'brakeDiscs') {
        return { image: dedicatedIcons[icon], position: 'center' };
    }
    return { position: positions[icon] };
}
