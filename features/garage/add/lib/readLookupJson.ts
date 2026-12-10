type LookupJson = { status: 200; body: unknown } | { status: 400 | 413 };

export async function readLookupJson(request: Request, maxBytes: number): Promise<LookupJson> {
    const declaredLength = request.headers.get('content-length');
    if (declaredLength !== null && Number(declaredLength) > maxBytes) return { status: 413 };
    const reader = request.body?.getReader();
    if (!reader) return { status: 400 };

    try {
        const chunks: Uint8Array[] = [];
        let size = 0;
        while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            size += value.byteLength;
            if (size > maxBytes) {
                void reader.cancel().catch(() => {});
                return { status: 413 };
            }
            chunks.push(value);
        }
        return { status: 200, body: JSON.parse(Buffer.concat(chunks, size).toString('utf8')) };
    } catch {
        return { status: 400 };
    } finally {
        reader.releaseLock();
    }
}
