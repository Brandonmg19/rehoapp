"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { PageHeader, StatCard, StatusBadge, cardCls, btnDark } from "@/components/ui";

type Log = { id: string; type: string; quantity_change: number; reason: string | null; created_at: string; variant_id: string };
type Variant = { id: string; product_id: string; variant_name: string | null; sku_variant: string };
type Product = { id: string; name: string };
type Invitation = { id: string; email: string; is_used: boolean; expires_at: string };
type Profile = { id: string; email: string | null; role: string; is_active: boolean };

export default function BitacoraManager() {
  const [logs, setLogs] = useState<Log[]>([]);
  const [variants, setVariants] = useState<Variant[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filterType, setFilterType] = useState("todos");
  const [search, setSearch] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    const [l, v, p, i, pr] = await Promise.all([
      supabase.from("inventory_logs").select("*").order("created_at", { ascending: false }).limit(200),
      supabase.from("product_variants").select("*"),
      supabase.from("products").select("*"),
      supabase.from("invitations").select("*"),
      supabase.from("profiles").select("*"),
    ]);
    const firstError = [l, v, p, i, pr].find((r) => r.error)?.error;
    setError(firstError ? firstError.message : "");
    setLogs((l.data ?? []) as Log[]);
    setVariants((v.data ?? []) as Variant[]);
    setProducts((p.data ?? []) as Product[]);
    setInvitations((i.data ?? []) as Invitation[]);
    setProfiles((pr.data ?? []) as Profile[]);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const variantName = useCallback((variantId: string) => {
    const v = variants.find((x) => x.id === variantId);
    const p = products.find((x) => x.id === v?.product_id);
    return `${p?.name ?? "Producto"} ${v?.variant_name ?? ""} (${v?.sku_variant ?? ""})`.trim();
  }, [variants, products]);

  const alerts = useMemo(() => {
    const list: { label: string; detail: string; href: string }[] = [];
    const expired = invitations.filter((i) => !i.is_used && new Date(i.expires_at) < new Date());
    if (expired.length) list.push({ label: `${expired.length} invitación(es) vencida(s)`, detail: expired.map((i) => i.email).join(", "), href: "/equipo" });
    const inactive = profiles.filter((p) => !p.is_active);
    if (inactive.length) list.push({ label: `${inactive.length} usuario(s) desactivado(s)`, detail: inactive.map((p) => p.email ?? "").join(", "), href: "/equipo" });
    if (profiles.length === 0) list.push({ label: "Sin usuarios con perfil", detail: "Crea la cuenta ADMIN desde /login si aún no existe.", href: "/login" });
    return list;
  }, [invitations, profiles]);

  const types = ["todos", ...Array.from(new Set(logs.map((l) => l.type)))];
  const filtered = logs.filter((l) =>
    (filterType === "todos" || l.type === filterType) &&
    (!search || variantName(l.variant_id).toLowerCase().includes(search.toLowerCase()) || (l.reason ?? "").toLowerCase().includes(search.toLowerCase()))
  );

  function exportCsv() {
    const rows = [["Fecha", "Tipo", "Producto", "Cambio", "Motivo"], ...filtered.map((l) => [new Date(l.created_at).toISOString(), l.type, variantName(l.variant_id), String(l.quantity_change), (l.reason ?? "").replaceAll(",", " ")])];
    const url = URL.createObjectURL(new Blob([rows.map((r) => r.join(",")).join("\n")], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url; a.download = "bitacora.csv"; a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <main className="p-6 md:p-8">
      <PageHeader title="Bitácora del sistema" description="Vista de desarrollador (solo ADMIN): auditoría de movimientos y alertas de salud del sistema — falencias, vencimientos y actividad.">
        <button onClick={exportCsv} className={btnDark}>⬇ Exportar bitácora CSV</button>
      </PageHeader>

      {error && <div className="mb-5 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">{error}</div>}

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Movimientos registrados" value={String(logs.length)} tone="blue" hint="Entradas, ventas, traspasos y ajustes" />
        <StatCard label="Alertas del sistema" value={String(alerts.length)} tone={alerts.length ? "amber" : "green"} />
        <StatCard label="Usuarios" value={String(profiles.length)} hint={`${profiles.filter((p) => p.is_active).length} activos`} />
        <StatCard label="Invitaciones" value={String(invitations.length)} hint={`${invitations.filter((i) => !i.is_used).length} pendientes`} />
      </div>

      <section className={`${cardCls} mb-6`}>
        <h2 className="font-bold text-slate-900">🧭 Alertas / posibles falencias</h2>
        {alerts.length === 0 ? (
          <p className="mt-3 rounded-2xl bg-green-50 p-4 text-sm text-green-800">✓ Sin alertas por ahora: invitaciones y usuarios en orden. Los productos sin stock o con stock bajo se ven en el Panel e Inventario.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {alerts.map((a, idx) => (
              <li key={idx} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-amber-50 px-4 py-3 text-sm">
                <span><b>{a.label}</b> <span className="text-slate-500">— {a.detail}</span></span>
                <Link href={a.href} className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-bold text-white">Revisar →</Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={cardCls}>
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-lg font-bold">Historial de movimientos (Kardex)</h2>
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar producto o motivo…" className="ml-auto w-full rounded-xl border border-slate-200 px-3 py-2 text-sm sm:w-64" />
          <select value={filterType} onChange={(e) => setFilterType(e.target.value)} className="rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold">
            {types.map((t) => <option key={t} value={t}>{t === "todos" ? "Todos los tipos" : t}</option>)}
          </select>
        </div>

        {loading ? <p className="mt-4 text-slate-500">Cargando bitácora…</p> : filtered.length === 0 ? (
          <p className="mt-4 rounded-2xl bg-slate-50 p-5 text-sm text-slate-500">Sin movimientos con ese filtro. Las ventas, traspasos y ajustes de stock se registran aquí automáticamente.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-400">
                  <th className="py-2 pr-3">Fecha</th><th className="py-2 pr-3">Tipo</th><th className="py-2 pr-3">Producto</th><th className="py-2 pr-3">Motivo</th><th className="py-2 text-right">Cambio</th>
                </tr>
              </thead>
              <tbody>
                {filtered.slice(0, 100).map((l) => (
                  <tr key={l.id} className="border-b border-slate-100">
                    <td className="whitespace-nowrap py-2.5 pr-3 text-slate-500">{new Date(l.created_at).toLocaleString("es")}</td>
                    <td className="py-2.5 pr-3"><StatusBadge text={l.type === "VENTA" ? "PENDIENTE" : l.type === "ENTRADA" ? "PAGADA" : "PRESUPUESTO"} /></td>
                    <td className="py-2.5 pr-3 font-medium text-slate-800">{variantName(l.variant_id)}</td>
                    <td className="py-2.5 pr-3 text-slate-500">{l.reason ?? "—"}</td>
                    <td className={`py-2.5 text-right font-extrabold ${l.quantity_change >= 0 ? "text-green-700" : "text-red-600"}`}>{l.quantity_change > 0 ? "+" : ""}{l.quantity_change}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
