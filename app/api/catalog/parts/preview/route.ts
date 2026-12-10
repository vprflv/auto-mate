import { execFile } from 'node:child_process';
import { join } from 'node:path';
import { adminAccountResponse, getAdministratorAccess } from '@/features/admin/lib/adminAccountAccess';

export const runtime = 'nodejs';

const maxRequestBytes = 5 * 1024 * 1024;

async function readPreviewInput(request: Request): Promise<string> {
    const reader = request.body?.getReader();
    if (!reader) return '';

    const chunks: Uint8Array[] = [];
    let size = 0;
    while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > maxRequestBytes) {
            await reader.cancel();
            throw new RangeError('Request is too large');
        }
        chunks.push(value);
    }
    return Buffer.concat(chunks).toString('utf8');
}

export async function POST(request: Request) {
    try {
        const access = await getAdministratorAccess(request.headers);
        if (access.status !== 200) return adminAccountResponse({ error: access.message }, access.status);
    } catch {
        return adminAccountResponse({ error: 'Админка временно недоступна.' }, 503);
    }

    let input: string;
    try {
        input = await readPreviewInput(request);
    } catch (error) {
        return Response.json({ error: error instanceof RangeError ? 'Партия вместе с каталогом превышает 5 МБ.' : 'Не удалось прочитать запрос.' },
            { status: error instanceof RangeError ? 413 : 400 });
    }

    const python = process.env.AUTO_MATE_PYTHON_EXECUTABLE || 'python';
    const script = join(process.cwd(), 'scripts', 'preview_parts_import.py');
    try {
        const output = await new Promise<string>((resolve, reject) => {
            const child = execFile(python, ['-B', script, '--stdin'], {
                timeout: 5_000, maxBuffer: 5 * 1024 * 1024, signal: request.signal, windowsHide: true, encoding: 'utf8',
            }, (error, stdout) => error ? reject(error) : resolve(stdout));
            child.stdin?.on('error', reject);
            child.stdin?.end(input, 'utf8');
        });
        const result = JSON.parse(output);
        return Response.json(result, { status: result.error ? 400 : 200 });
    } catch {
        return Response.json({ error: 'Не удалось запустить предпросмотр. Проверьте настройки Python на сервере.' }, { status: 503 });
    }
}
