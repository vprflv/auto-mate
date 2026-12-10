const bodyStyles = [
    { image: 'pickup', aliases: ['пикап', 'pickup', 'pick up'] },
    { image: 'crossover', aliases: ['кроссовер', 'crossover', 'cuv'] },
    { image: 'suv', aliases: ['внедорожник', 'джип', 'suv', 'sport utility vehicle', 'off road vehicle'] },
    { image: 'convertible', aliases: ['кабриолет', 'родстер', 'convertible', 'cabriolet', 'cabrio', 'roadster'] },
    { image: 'minivan', aliases: ['минивэн', 'минивен', 'мини вэн', 'мини вен', 'minivan', 'mini van', 'mpv', 'multi purpose vehicle'] },
    { image: 'wagon', aliases: ['универсал', 'station wagon', 'wagon', 'estate', 'kombi', 'combi'] },
    { image: 'liftback', aliases: ['лифтбек', 'лифтбэк', 'liftback', 'lift back', 'sportback'] },
    { image: 'hatchback', aliases: ['хэтчбек', 'хетчбек', 'хэтчбэк', 'хетчбэк', 'hatchback', 'hatch back'] },
    { image: 'sedan', aliases: ['седан', 'sedan', 'saloon'] },
    { image: 'van', aliases: ['фургон', 'van'] },
] as const;

const genericSketch = { src: '/images/car-photo-placeholder.webp', width: 800, height: 354 };

export function getCarPhotoPlaceholder(bodyClass?: string) {
    const body = (bodyClass ?? '').normalize('NFC').toLowerCase().replaceAll('ё', 'е')
        .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    const words = ` ${body} `;
    const style = bodyStyles.find(({ aliases }) => aliases.some(alias => words.includes(` ${alias} `)));

    return style
        ? { src: `/images/car-placeholders/${style.image}.webp`, width: 720, height: 360 }
        : genericSketch;
}
