import type { Metadata } from 'next';
import { Onest } from 'next/font/google';
import './globals.css';
import { Providers } from './providers';
import AppHeader from '@/components/layout/AppHeader';
import { GuestModeNotice } from '@/features/auth/components/GuestModeNotice';
import { GarageAccountBoundary } from '@/features/garage/components/GarageAccountBoundary';
import { brand } from '@/features/lib/brand';
import { defaultTheme, THEME_STORAGE_KEY, themes } from '@/features/lib/theme';

const onest = Onest({ subsets: ['cyrillic', 'latin'], variable: '--font-onest' });

const restoreTheme = `try {
    const saved = localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)});
    if (${JSON.stringify(themes)}.includes(saved)) {
        document.documentElement.dataset.theme = saved;
    }
} catch {}`;

export const metadata: Metadata = {
    title: `${brand.name} — ${brand.tagline}`,
    description: brand.description,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
    return (
        <html lang="ru" className={onest.variable} data-theme={defaultTheme} suppressHydrationWarning>
        <head>
            <script dangerouslySetInnerHTML={{ __html: restoreTheme }} />
        </head>
        <body className="bg-[var(--bg)] text-[var(--text)]">
        <Providers>
            <AppHeader />
            <GuestModeNotice />
            <GarageAccountBoundary>{children}</GarageAccountBoundary>
        </Providers>
        </body>
        </html>
    );
}
