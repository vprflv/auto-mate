function parseOrigin(value: string | undefined): string | null {
    if (!value) return null;
    try {
        return new URL(value).origin;
    } catch {
        return null;
    }
}

export function isTrustedRequestOrigin(request: Request, allowMissingOrigin = false): boolean {
    const origin = request.headers.get('origin');
    if (!origin) return allowMissingOrigin;

    const requestUrl = new URL(request.url);
    const host = request.headers.get('host')?.trim();
    const hostOrigin = host ? parseOrigin(`${requestUrl.protocol}//${host}`) : null;

    return origin === requestUrl.origin ||
        origin === hostOrigin ||
        origin === parseOrigin(process.env.BETTER_AUTH_URL);
}
