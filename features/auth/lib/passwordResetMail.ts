import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createTransport } from 'nodemailer';
import { brand } from '@/features/lib/brand';

export const resetPasswordPath = '/reset-password';
export const resetPasswordTokenLifetime = 30 * 60;

type Message = { to: string; subject: string; text: string };
type SendMessage = (message: Message) => Promise<void>;

export function getPasswordResetSender(baseURL: string) {
    let send: SendMessage;
    const smtp = process.env.AUTH_SMTP_URL;
    const from = process.env.AUTH_MAIL_FROM;
    if (smtp && from) {
        let url: URL;
        let auth: { user: string; pass: string } | undefined;
        try {
            url = new URL(smtp);
            if (url.username) auth = { user: decodeURIComponent(url.username), pass: decodeURIComponent(url.password) };
        } catch {
            return undefined;
        }
        if ((url.protocol !== 'smtp:' && url.protocol !== 'smtps:') || !url.hostname) return undefined;
        const secure = url.protocol === 'smtps:';
        const transport = createTransport({
            host: url.hostname,
            port: Number(url.port) || (secure ? 465 : 587),
            secure,
            requireTLS: !secure && process.env.NODE_ENV === 'production',
            auth,
            connectionTimeout: 10_000,
            socketTimeout: 15_000,
        });
        send = async message => { await transport.sendMail({ from, ...message }); };
    } else if (process.env.NODE_ENV === 'development' && process.env.AUTO_MATE_RESET_OUTBOX === '1' &&
        ['localhost', '127.0.0.1', '[::1]'].includes(new URL(baseURL).hostname)) {
        const directory = join(process.cwd(), '.local-mail');
        send = async message => {
            await mkdir(directory, { recursive: true, mode: 0o700 });
            await writeFile(join(directory, randomUUID() + '.txt'),
                `Кому: ${message.to}\nТема: ${message.subject}\n\n${message.text}`,
                { encoding: 'utf8', mode: 0o600, flag: 'wx' });
        };
    } else {
        return undefined;
    }

    return async (to: string, url: string) => {
        const link = new URL(url);
        link.searchParams.set('callbackURL', resetPasswordPath);
        await send({
            to,
            subject: `Восстановление пароля ${brand.name}`,
            text: [
                `Чтобы установить новый пароль для ${brand.name}, откройте ссылку:`,
                link.href,
                `Ссылка действует ${resetPasswordTokenLifetime / 60} минут. Если вы не запрашивали сброс, проигнорируйте это письмо.`,
            ].join('\n\n'),
        });
    };
}
