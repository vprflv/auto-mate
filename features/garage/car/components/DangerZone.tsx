type Props = {
    onDelete: () => void;
};

export default function DangerZone({ onDelete }: Props) {
    return (
        <section className="border border-red-900/40 bg-red-950/20 rounded-3xl p-6 [html[data-theme=light]_&]:border-[#efcaca] [html[data-theme=light]_&]:bg-[#fff8f8]">
            <h2 className="text-lg font-semibold text-red-400 mb-2 [html[data-theme=light]_&]:text-[var(--danger)]">
                Удаление автомобиля
            </h2>
            <p className="text-sm text-zinc-400 mb-4 [html[data-theme=light]_&]:text-[var(--text-muted)]">
                Удаление автомобиля также удалит всю историю его обслуживания.
            </p>
            <button type="button"
                onClick={onDelete}
                className="bg-red-600/20 hover:bg-red-600/30 text-red-400 border border-red-800 px-5 py-2.5 rounded-xl text-sm font-medium transition [html[data-theme=light]_&]:border-[#efcaca] [html[data-theme=light]_&]:bg-white [html[data-theme=light]_&]:text-[var(--danger)] [html[data-theme=light]_&]:hover:bg-[#ffeaea]"
            >
                Удалить автомобиль
            </button>
        </section>
    );
}