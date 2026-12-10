'use client';

import { useState, type ReactNode } from 'react';
import { brand } from '@/features/lib/brand';
import HomeBrandName from './HomeBrandName';

type FaqItem = {
    question: ReactNode;
    answer: ReactNode;
};

const faqBrandClass = 'text-[var(--link)] [html[data-theme=light]_&]:text-[#0079c4]';

const faqData: FaqItem[] = [
    {
        question: <>Что такое <span className={faqBrandClass}>{brand.name}</span></>,
        answer:
            'Это ваш персональный помощник по уходу за автомобилем. Добавил машину один раз — и вся история обслуживания всегда под рукой.',
    },
    {
        question: 'Зачем это нужно?',
        answer:
            <>Многие забывают, какое масло заливали, какие колодки стояли и когда было последнее ТО. <HomeBrandName /> хранит всю эту информацию в одном месте, чтобы ты больше не терял чеки и не вспоминал на сервисе.</>,
    },
    {
        question: 'Что я смогу делать в приложении?',
        answer:
            'Добавлять автомобили по VIN, вести историю обслуживания, сохранять фото расходников и чеков, искать запчасти под свою машину и получать напоминания о следующем ТО.',
    },
    {
        question: <>Кому подойдёт <span className={faqBrandClass}>{brand.name}</span>?</>,
        answer:
            'Обычным автовладельцам, которые хотят навести порядок в обслуживании своей машины. Особенно полезно тем, у кого несколько авто или кто часто меняет расходники.',
    },
    {
        question: 'Нужно ли что-то устанавливать?',
        answer:
            <>Нет. <HomeBrandName /> работает прямо в браузере. Достаточно зарегистрироваться и добавить свой автомобиль.</>,
    },
];

export default function FaqSection() {
    const [openIndex, setOpenIndex] = useState<number | null>(0);

    const toggleFaq = (index: number) => {
        setOpenIndex(openIndex === index ? null : index);
    };

    return (
        <section className="relative z-10 py-24 px-6 bg-transparent">
            <div className="max-w-3xl mx-auto relative z-10">
                <h2 className="text-4xl font-bold text-center mb-4 text-[var(--text)]">
                    Что такое <span className={faqBrandClass}>{brand.name}</span>?
                </h2>
                <p className="text-[var(--text-muted)] text-center mb-14">
                    Коротко о главном
                </p>

                <div className="space-y-4">
                    {faqData.map((item, index) => {
                        const isOpen = openIndex === index;

                        return (
                            <div
                                key={index}
                                className="bg-[var(--card)]/55 backdrop-blur-md border border-[var(--border)]/80 rounded-2xl overflow-hidden"
                            >
                                <button
                                    type="button"
                                    onClick={() => toggleFaq(index)}
                                    className="w-full flex items-center justify-between px-6 py-5 text-left hover:bg-[var(--input)]/60 transition"
                                >
                                    <span className="text-lg font-medium pr-4 text-[var(--text)]">
                                        {item.question}
                                    </span>
                                    <span
                                        className="text-2xl shrink-0 transition text-[var(--link)] [html[data-theme=light]_&]:text-[#00a7e4]"
                                    >
                                        {isOpen ? '−' : '+'}
                                    </span>
                                </button>

                                <div
                                    className={`grid transition-[grid-template-rows] duration-300 ease-out ${
                                        isOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
                                    }`}
                                >
                                    <div className="overflow-hidden">
                                        <div className="px-6 pb-6 pt-4 text-[var(--text-muted)] leading-relaxed border-t border-[var(--border)]/60">
                                            {item.answer}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>
        </section>
    );
}
