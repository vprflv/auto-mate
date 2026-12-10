export const minPasswordLength = 8;
export const maxPasswordLength = 128;
export const requiredPasswordSymbolMessage = 'Добавьте хотя бы один спецсимвол (например, !, @, # или %).';
export const predictablePasswordMessage = 'Пароль слишком предсказуемый. Попробуйте сочетание нескольких слов.';

const commonPasswords = new Set([
    'password', 'passw0rd', 'qwerty', 'admin', 'letmein', 'welcome', 'iloveyou',
    'пароль', 'йцукен', 'automate',
]);
const sequences = [
    '01234567890123456789',
    'abcdefghijklmnopqrstuvwxyz',
    'абвгдеёжзийклмнопрстуфхцчшщъыьэюя',
    'qwertyuiop', 'asdfghjkl', 'zxcvbnm',
    'йцукенгшщзхъ', 'фывапролджэ', 'ячсмитьбю',
].flatMap(sequence => [sequence, Array.from(sequence).reverse().join('')]);

const repeated = /^([\s\S]+?)\1+$/u;
const specialSymbol = /[^\p{L}\p{N}\s]/u;

function hasPredictableDigitTail(password: string): boolean {
    const digits = /^\p{L}{0,6}(\d{8,})$/u.exec(password)?.[1];
    if (!digits) return false;
    if (repeated.test(digits) || sequences.some(sequence => sequence.includes(digits))) return true;

    const counts = Array<number>(10).fill(0);
    for (const digit of digits) counts[Number(digit)]++;
    const [mostCommon, secondMostCommon] = counts.sort((a, b) => b - a);
    return mostCommon + secondMostCommon >= digits.length * 0.8;
}

export function getNewPasswordError(password: string): string | undefined {
    if (password.length < minPasswordLength) return `Пароль должен содержать минимум ${minPasswordLength} символов.`;
    if (password.length > maxPasswordLength) return 'Пароль слишком длинный.';

    const simple = password.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
    const base = simple.replace(/\d+$/, '');
    if (repeated.test(password.toLowerCase()) ||
        (simple.length >= 4 && (repeated.test(simple) || sequences.some(sequence => sequence.includes(simple)))) ||
        commonPasswords.has(simple) || commonPasswords.has(base) || !password.trim() || hasPredictableDigitTail(simple)) {
        return predictablePasswordMessage;
    }
    if (!specialSymbol.test(password)) return requiredPasswordSymbolMessage;
}

export function assessPassword(password: string, error = getNewPasswordError(password)) {
    if (!password) return { level: 0, hints: [] };
    if (error) return { level: 1, hints: [] };

    const hasUppercase = /\p{Lu}/u.test(password);
    const hasLowercase = /\p{Ll}/u.test(password);
    const hasNumber = /\p{N}/u.test(password);
    const hasSymbol = specialSymbol.test(password);
    const variety = [hasUppercase, hasLowercase, hasNumber, hasSymbol].filter(Boolean).length;
    const level = password.length >= 12 && variety >= 3
        ? 3 : password.length >= 12 || variety >= 3 ? 2 : 1;
    const hints = [
        !hasUppercase && 'Добавьте заглавную букву',
        !hasNumber && 'Добавьте цифру',
        password.length < 12 && 'Попробуйте сделать пароль длиннее',
    ].filter(Boolean);
    return { level, hints: level === 3 ? [] : hints.slice(0, 2) };
}
