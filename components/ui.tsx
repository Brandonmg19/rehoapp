import type { ReactNode } from "react";

export const inputCls =
  "w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 shadow-sm outline-none transition focus:border-green-500 focus:ring-2 focus:ring-green-100";
export const labelCls = "mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-500";
export const btnPrimary =
  "btn3d rounded-xl bg-green-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-green-700 disabled:opacity-50";
export const btnDark =
  "btn3d rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-700 disabled:opacity-50";
export const cardCls = "rounded-3xl border border-slate-100 bg-white p-6 shadow-sm";

export function PageHeader({ title, description, children }: { title: string; description: string; children?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
      <div>
        <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">{title}</h1>
        <p className="mt-1 max-w-2xl text-slate-500">{description}</p>
      </div>
      {children}
    </div>
  );
}

export function StatCard({ label, value, hint, tone = "slate" }: { label: string; value: string; hint?: string; tone?: "green" | "red" | "amber" | "blue" | "slate" }) {
  const tones: Record<string, string> = {
    green: "bg-green-50 text-green-700",
    red: "bg-red-50 text-red-700",
    amber: "bg-amber-50 text-amber-700",
    blue: "bg-blue-50 text-blue-700",
    slate: "bg-slate-50 text-slate-800",
  };
  return (
    <div className="rounded-3xl border border-slate-100 bg-white p-5 shadow-sm transition hover:shadow-md">
      <p className="text-sm font-medium text-slate-500">{label}</p>
      <p className={`mt-2 inline-block rounded-2xl px-3 py-1 text-2xl font-extrabold ${tones[tone]}`}>{value}</p>
      {hint && <p className="mt-2 text-xs text-slate-400">{hint}</p>}
    </div>
  );
}

export function StatusBadge({ text }: { text: string }) {
  const tones: Record<string, string> = {
    PAGADA: "bg-green-100 text-green-700", ENTREGADO: "bg-green-100 text-green-700", DISPONIBLE: "bg-green-100 text-green-700",
    PENDIENTE: "bg-amber-100 text-amber-700", PREPARANDO: "bg-amber-100 text-amber-700", EN_TRANSITO: "bg-blue-100 text-blue-700",
    ENVIADO: "bg-blue-100 text-blue-700", PRESUPUESTO: "bg-purple-100 text-purple-700",
    CANCELADA: "bg-red-100 text-red-600", FALLIDO: "bg-red-100 text-red-600", AGOTADO: "bg-red-100 text-red-600",
    DEVOLUCION: "bg-orange-100 text-orange-700",
  };
  return <span className={`rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-wide ${tones[text] ?? "bg-slate-100 text-slate-600"}`}>{text.replace("_", " ")}</span>;
}

export const money = (n: number) => `$${Number(n || 0).toFixed(2)}`;
