const prefix = 'automate-usage:';

export function consumeBrowserQuota(key: string, limit: number, windowMs: number): boolean {
    if (typeof window === 'undefined') return true;
    const storageKey = prefix + key;
    const now = Date.now();
    try {
        const saved: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '[]');
        const recent = Array.isArray(saved) ? saved.filter((value): value is number =>
            typeof value === 'number' && value > now - windowMs && value <= now) : [];
        if (recent.length >= limit) return false;
        localStorage.setItem(storageKey, JSON.stringify([...recent, now]));
    } catch {
        // Keep the guest interface usable when browser storage is unavailable.
    }
    return true;
}
