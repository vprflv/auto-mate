import Link from 'next/link';
import styles from './GarageEmpty.module.css';

export default function GarageEmpty() {
    return (
        /*
           Заменили фоны и бордеры на переменные.
           Вместо bg-[#161616]/70 теперь используется var(--bg-elevated) с прозрачностью,
           чтобы на кремовом фоне светлой темы плашка выглядела как чистый белый полупрозрачный слой.
        */
        <div className="text-center py-24 bg-[var(--bg-elevated)]/70 border border-[var(--border)]/60 rounded-3xl backdrop-blur-sm">
            <svg
                className={styles.illustration}
                viewBox="25 18 224 112"
                fill="none"
                stroke="currentColor"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
            >
                <path
                    strokeWidth="2.2"
                    d="M29 77
                       C29 74 30 71 30 66
                       C30 63 31 61 31 58
                       C31 55 32 54 34 53
                       C36 51 35 49 39 48
                       C43 47 45 45 49 41
                       C57 34 63 28 73 26
                       C89 23 104 22 119 23
                       C140 23 151 25 160 28
                       C172 32 183 41 190 47
                       C194 45 199 46 198 52
                       C211 56 226 58 236 68
                       C238 70 238 73 239 75
                       C242 78 242 82 243 86
                       C245 91 243 97 243 102
                       C243 104 245 106 243 108
                       C240 111 236 112 231 112
                       C228 118 223 121 213 120
                       C207 120 204 118 201 115
                       L141 119
                       C138 126 134 128 123 128
                       C115 129 110 124 107 112
                       L59 102
                       C57 109 54 111 46 110
                       C39 110 35 104 34 94
                       C31 91 30 89 30 85
                       C30 82 29 80 29 77 Z"
                />
                <path
                    strokeWidth="3"
                    d="M129 69 a8 8 0 1 1 12 7
                       c-3 2 -4 3 -4 7"
                />
                <circle cx="137" cy="90" r="1.7" fill="currentColor" stroke="none" />
            </svg>

            {/* Текст адаптируется под основную и приглушенную палитру темы */}
            <h2 className="text-2xl font-semibold mb-2 text-[var(--text)]">Гараж пуст</h2>
            <p className="text-[var(--text-muted)] mb-6 max-w-md mx-auto px-4">
                Добавь свой первый автомобиль по VIN — и начни вести историю обслуживания
            </p>

            {/*
               Кнопка использует созданные нами глобальные CSS-токены.
               В светлой теме она будет оранжевой, в тёмной — неоново-зелёной.
               Свечение (shadow) включается только для тёмного режима.
            */}
            <Link
                href="/garage/add"
                className="inline-block bg-[var(--btn-primary)] text-[var(--btn-primary-text)] px-8 py-3 rounded-2xl font-medium transition-all duration-200 hover:bg-[var(--btn-primary-hover)] cursor-pointer active:scale-95 [html[data-theme=dark]_&]:shadow-[0_0_16px_rgba(57,255,20,0.25)]"
            >
                Добавить автомобиль
            </Link>
        </div>
    );
}
