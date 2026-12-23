export function getMileageDecrease(mileage: number | undefined, previousMileage: number | undefined) {
    if (mileage === undefined || previousMileage === undefined || mileage >= previousMileage) return null;
    return { mileage, previousMileage };
}

export function confirmLowerMileage(
    mileage: number | undefined,
    previousMileage: number | undefined,
): boolean {
    const decrease = getMileageDecrease(mileage, previousMileage);
    if (!decrease) return true;

    const format = new Intl.NumberFormat('ru-RU');
    return window.confirm(
        `Введённый пробег (${format.format(decrease.mileage)} км) ниже сохранённого (${format.format(decrease.previousMileage)} км). ` +
        'Проверьте значение. Сохранить меньший пробег?',
    );
}
