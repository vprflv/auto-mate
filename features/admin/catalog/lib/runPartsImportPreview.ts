import { execFile } from 'node:child_process';
import { join } from 'node:path';

export async function runPartsImportPreview(
    input: string,
    signal?: AbortSignal,
): Promise<unknown> {
    const python = process.env.AUTO_MATE_PYTHON_EXECUTABLE || 'python';
    const script = join(process.cwd(), 'scripts', 'preview_parts_import.py');

    const output = await new Promise<string>((resolve, reject) => {
        const child = execFile(python, ['-B', script, '--stdin'], {
            timeout: 5000,
            maxBuffer: 5 * 1024 * 1024,
            signal,
            windowsHide: true,
            encoding: 'utf8',
        }, (error, stdout) => {
            if (error) reject(error);
            else resolve(stdout);
        });

        child.stdin?.on('error', reject);
        child.stdin?.end(input, 'utf8');
    });

    return JSON.parse(output);
}