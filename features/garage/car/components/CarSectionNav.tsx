'use client';

import { useRef } from 'react';
import type { ComponentProps, ComponentType, CSSProperties, KeyboardEvent, ReactNode } from 'react';

import {
    ChevronLeft,
    ChevronRight,
    ClipboardPlus,
    History,
    Pencil,
    Settings,
    Trash2,
} from 'lucide-react';

import type { CarSection } from '@/features/garage/car/types/types';

import styles from './CarSectionNav.module.css';

type SectionIconProps = Pick<ComponentProps<'svg'>, 'className' | 'aria-hidden'>;

function OverviewCarIcon({ 'aria-hidden': ariaHidden }: SectionIconProps) {
    return (
        <span
            aria-hidden={ariaHidden}
            className={styles.overviewMask}
            style={{ maskImage: 'url("/images/garage-overview-icon.png")' }}
        />
    );
}

function CatalogGearIcon({ children, ...props }: SectionIconProps & { children: ReactNode }) {
    return (
        <svg
            {...props}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
        >
            <path d="M10.2 4.2V1.7h3.6v2.5l2.4 1 1.8-1.8L20.6 6l-1.8 1.8 1 2.4h2.5v3.6h-2.5
                l-1 2.4 1.8 1.8-2.6 2.6-1.8-1.8-2.4 1v2.5h-3.6v-2.5l-2.4-1L6 20.6 3.4 18l1.8-1.8-1-2.4H1.7v-3.6h2.5
                l1-2.4L3.4 6 6 3.4l1.8 1.8Z"
            />
            <g fill="currentColor" stroke="none">{children}</g>
        </svg>
    );
}

function PersonalCatalogIcon(props: SectionIconProps) {
    return (
        <CatalogGearIcon {...props}>
            <circle cx="12" cy="9.3" r="2.3" />
            <path d="M8 16.8v-.7a4 4 0 0 1 8 0v.7Z" />
        </CatalogGearIcon>
    );
}

function SharedCatalogIcon(props: SectionIconProps) {
    return (
        <svg {...props} viewBox="0 0 24 24" fill="currentColor" overflow="visible">
            <Settings size={12} x={6} y={-1.5} strokeWidth={2.25} />
            <circle cx="5.3" cy="14.2" r="1.85" />
            <circle cx="12" cy="14.2" r="1.85" />
            <circle cx="18.7" cy="14.2" r="1.85" />
            <path d="M2.6 22v-2a2.7 2.7 0 0 1 5.4 0v2Zm6.7 0v-2a2.7 2.7 0 0 1 5.4 0v2Zm6.7 0v-2a2.7 2.7 0 0 1 5.4 0v2Z" />
        </svg>
    );
}

const MENU = [
    {
        id: 'overview',
        label: 'Обзор',
        icon: OverviewCarIcon,
    },
    {
        id: 'catalog',
        label: 'Мой каталог',
        icon: PersonalCatalogIcon,
    },
    {
        id: 'ai-catalog',
        label: 'Общий каталог',
        icon: SharedCatalogIcon,
    },
    {
        id: 'service',
        label: 'История ТО',
        icon: History,
    },
    {
        id: 'add-service',
        label: 'Добавить ТО',
        icon: ClipboardPlus,
    },
    {
        id: 'edit',
        label: 'Редактировать',
        icon: Pencil,
    },
    {
        id: 'danger',
        label: 'Удаление авто',
        icon: Trash2,
    },
] satisfies {
    id: CarSection;
    label: string;
    icon: ComponentType<SectionIconProps>;
}[];
type Props = {
    section: CarSection;
    onChange: (section: CarSection) => void;
    contentId?: string;
};

type TileStyle = CSSProperties & {
    '--section-offset': number;
    '--section-scale': number;
    '--section-drop': string;
    '--section-turn': string;
    '--section-opacity': number;
};

function getOffset(
    index: number,
    activeIndex: number
): number {
    return index - activeIndex;
}

export default function CarSectionNav({
                                          section,
                                          onChange,
                                          contentId = 'car-section-content',
                                      }: Props) {
    const buttons = useRef(
        new Map<CarSection, HTMLButtonElement>()
    );

    const activeIndex = MENU.findIndex(
        (item) => item.id === section
    );

    const move = (
        direction: number,
        focusTab = false
    ) => {
        const nextIndex = Math.max(
            0,
            Math.min(
                MENU.length - 1,
                activeIndex + direction
            )
        );

        if (nextIndex === activeIndex) return;

        const nextSection: CarSection = MENU[nextIndex].id;

        onChange(nextSection);

        const nextButton = buttons.current.get(nextSection);

        if (focusTab && nextButton) {
            nextButton.focus();
        }
    };

    const handleKeyDown = (
        event: KeyboardEvent<HTMLDivElement>
    ) => {
        if (
            event.key !== 'ArrowLeft' &&
            event.key !== 'ArrowRight'
        ) {
            return;
        }

        event.preventDefault();

        const target = event.target;

        const focusTab =
            target instanceof HTMLElement &&
            Boolean(target.closest('[role="tab"]'));

        move(
            event.key === 'ArrowRight' ? 1 : -1,
            focusTab
        );
    };

    return (
        <div
            className={styles.root}
            onKeyDown={handleKeyDown}
        >
            <button
                type="button"
                className={styles.arrow}
                aria-label="Предыдущий раздел"
                onClick={() => move(-1)}
            >
                <ChevronLeft size={48} strokeWidth={1.4} aria-hidden="true" />
            </button>

            <div
                className={styles.viewport}
                role="tablist"
                aria-label="Разделы автомобиля"
                aria-orientation="horizontal"
            >
                {MENU.map((item, index) => {
                    const offset = getOffset(
                        index,
                        activeIndex
                    );

                    const distance = Math.abs(offset);
                    const active = offset === 0;
                    const Icon = item.icon;

                    const tileStyle: TileStyle = {
                        '--section-offset': offset,

                        '--section-scale': active
                            ? 1.08
                            : distance === 1
                                ? 0.8
                                : 0.64,

                        '--section-drop': active
                            ? '0px'
                            : distance === 1
                                ? '13px'
                                : '23px',

                        '--section-turn':
                            offset === 0
                                ? '0deg'
                                : offset < 0
                                    ? '16deg'
                                    : '-16deg',

                        '--section-opacity': active
                            ? 1
                            : distance === 1
                                ? 0.8
                                : 0.46,

                        zIndex: 5 - distance,
                    };

                    return (
                        <button
                            key={item.id}
                            ref={(element: HTMLButtonElement | null) => {
                                if (element) {
                                    buttons.current.set(item.id, element);
                                } else {
                                    buttons.current.delete(item.id);
                                }
                            }}
                            type="button"
                            id={`${contentId}-tab-${item.id}`}
                            role="tab"
                            aria-selected={active}
                            aria-controls={contentId}
                            tabIndex={active ? 0 : -1}
                            data-danger={
                                item.id === 'danger'
                            }
                            className={styles.tab}
                            style={tileStyle}
                            onClick={() =>
                                onChange(item.id)
                            }
                        >
                            <span className={styles.tile}>
                                <Icon
                                    className={styles.icon}
                                    aria-hidden="true"
                                />
                            </span>

                            <span className={styles.label}>
                                {item.label}
                            </span>
                        </button>
                    );
                })}
            </div>

            <button
                type="button"
                className={styles.arrow}
                aria-label="Следующий раздел"
                onClick={() => move(1)}
            >
                <ChevronRight size={48} strokeWidth={1.4} aria-hidden="true" />
            </button>
        </div>
    );
}