"use client";

export default function PrintButton({ label = "🖨 Imprimir / Guardar PDF" }: { label?: string }) {
  return (
    <button
      onClick={() => window.print()}
      className="rounded-2xl bg-slate-900 px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-slate-700 print:hidden"
    >
      {label}
    </button>
  );
}
