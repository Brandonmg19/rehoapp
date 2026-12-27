"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import { PageHeader, StatCard, cardCls, btnDark, money } from "@/components/ui";

type Sale = { id: string; invoice_number: number; grand_total: number; status: string; created_at: string };
type SaleItem = { sale_id: string; variant_id: string; quantity: number; price_at_sale: number };
type Variant = { id: string; product_id: string; variant_name: string | null; sale_price: number; purchase_price: number };
type Product = { id: string; name: string; category_id: string | null };
type Category = { id: string; name: string };
type Inv = { variant_id: string; quantity: number; min_stock: number };

const COLORS = ["#16a34a", "#2563eb", "#f59e0b", "#dc2626", "#9333ea", "#0891b2", "#475569"];

export default function ReportesManager() {
  const [sales, setSales] = useState<Sale[]>([]);
  const [items, setItems] = useState<SaleItem[]>([]);
  const [variants, setVariants] = useState<Variant[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [inventory, setInventory] = useState<Inv[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    const [s, i, v, p, c, inv] = await Promise.all([
      supabase.from("sales").select("*").order("created_at", { ascending: false }),
      supabase.from("sale_items").select("*"),
      supabase.from("product_variants").select("*"),
      supabase.from("products").select("*"),
      supabase.from("categories").select("*"),
      supabase.from("inventory").select("*"),
    ]);
    const firstError = [s, i, v, p, c, inv].find((r) => r.error)?.error;
    setError(firstError ? firstError.message : "");
    setSales((s.data ?? []) as Sale[]);
    setItems((i.data ?? []) as SaleItem[]);
    setVariants((v.data ?? []) as Variant[]);
    setProducts((p.data ?? []) as Product[]);
    setCategories((c.data ?? []) as Category[]);
    setInventory((inv.data ?? []) as Inv[]);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const variantById = useMemo(() => new Map(variants.map((v) => [v.id, v])), [variants]);
  const productById = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  const paidSales = sales.filter((s) => s.status !== "CANCELADA");
  const totalSales = paidSales.reduce((sum, s) => sum + Number(s.grand_total), 0);
  const profit = items.reduce((sum, it) => {
    const v = variantById.get(it.variant_id);
    return sum + it.quantity * (Number(it.price_at_sale) - Number(v?.purchase_price ?? 0));
  }, 0);
  const unitsSold = items.reduce((sum, it) => sum + it.quantity, 0);

  const last7 = useMemo(() => {
    const days: { label: string; total: number }[] = [];
    for (let d = 6; d >= 0; d--) {
      const date = new Date(); date.setHours(0, 0, 0, 0); date.setDate(date.getDate() - d);
      const next = new Date(date); next.setDate(next.getDate() + 1);
      const total = paidSales.filter((s) => { const t = new Date(s.created_at); return t >= date && t < next; }).reduce((sum, s) => sum + Number(s.grand_total), 0);
      days.push({ label: date.toLocaleDateString("es", { weekday: "short" }), total });
    }
    return days;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sales]);

  const topProducts = useMemo(() => {
    const map = new Map<string, { name: string; units: number; profit: number }>();
    items.forEach((it) => {
      const v = variantById.get(it.variant_id);
      const name = `${productById.get(v?.product_id ?? "")?.name ?? "Producto"} ${v?.variant_name ?? ""}`.trim();
      const cur = map.get(it.variant_id) ?? { name, units: 0, profit: 0 };
      cur.units += it.quantity;
      cur.profit += it.quantity * (Number(it.price_at_sale) - Number(v?.purchase_price ?? 0));
      map.set(it.variant_id, cur);
    });
    return [...map.values()].sort((a, b) => b.profit - a.profit).slice(0, 5);
  }, [items, variantById, productById]);

  const stockByCategory = useMemo(() => {
    const map = new Map<string, number>();
    inventory.forEach((row) => {
      const v = variantById.get(row.variant_id);
      const p = v ? productById.get(v.product_id) : undefined;
      const cat = categories.find((c) => c.id === p?.category_id)?.name ?? "Sin categoría";
      map.set(cat, (map.get(cat) ?? 0) + row.quantity);
    });
    return [...map.entries()].map(([name, units]) => ({ name, units })).sort((a, b) => b.units - a.units);
  }, [inventory, variantById, productById, categories]);

  const totalStock = stockByCategory.reduce((s, c) => s + c.units, 0);
  const donut = useMemo(() => {
    if (!totalStock) return "conic-gradient(#e2e8f0 0 100%)";
    let acc = 0;
    const parts = stockByCategory.map((c, idx) => {
      const from = acc; acc += (c.units / totalStock) * 100;
      return `${COLORS[idx % COLORS.length]} ${from}% ${acc}%`;
    });
    return `conic-gradient(${parts.join(",")})`;
  }, [stockByCategory, totalStock]);

  function exportCsv() {
    const rows = [["Nº", "Fecha", "Estado", "Total"], ...sales.map((s) => [String(s.invoice_number), new Date(s.created_at).toISOString(), s.status, String(s.grand_total)])];
    const csv = rows.map((r) => r.join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url; a.download = "reporte-ventas.csv"; a.click();
    URL.revokeObjectURL(url);
  }

  const maxDay = Math.max(1, ...last7.map((d) => d.total));

  return (
    <main className="p-6 md:p-8">
      <PageHeader title="Reportes" description="Tus números en claro: ventas, ganancias, productos estrella y stock por categoría — con datos reales.">
        <button onClick={exportCsv} className={btnDark}>⬇ Exportar ventas CSV</button>
      </PageHeader>

      {error && <div className="mb-5 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">{error}</div>}

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Ventas totales" value={money(totalSales)} hint={`${paidSales.length} ventas (sin canceladas)`} tone="green" />
        <StatCard label="Ganancia bruta" value={money(profit)} hint="Precio de venta − costo de compra" tone="blue" />
        <StatCard label="Unidades vendidas" value={String(unitsSold)} />
        <StatCard label="Ticket promedio" value={paidSales.length ? money(totalSales / paidSales.length) : "$0.00"} hint="Por venta registrada" />
      </div>

      {loading ? <p className="text-slate-500">Calculando reportes…</p> : sales.length === 0 ? (
        <p className={`${cardCls} text-slate-500`}>Aún no hay ventas para analizar. Registra la primera en <a href="/ventas" className="font-bold text-green-700">Ventas</a> y aquí aparecerán tus gráficos.</p>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <section className={cardCls}>
            <h2 className="font-bold text-slate-900">Ventas — últimos 7 días</h2>
            <div className="mt-6 flex h-44 items-end gap-3">
              {last7.map((d) => (
                <div key={d.label} className="flex flex-1 flex-col items-center gap-2">
                  <span className="text-[11px] font-bold text-green-700">{d.total ? money(d.total) : ""}</span>
                  <div className="w-full rounded-t-2xl bg-gradient-to-t from-green-700 to-green-400 transition-all" style={{ height: `${Math.max(4, (d.total / maxDay) * 120)}px` }} />
                  <span className="text-xs capitalize text-slate-400">{d.label}</span>
                </div>
              ))}
            </div>
          </section>

          <section className={cardCls}>
            <h2 className="font-bold text-slate-900">🏆 Productos que más ganancia dejan</h2>
            {topProducts.length === 0 ? <p className="mt-3 text-sm text-slate-500">Sin ventas todavía.</p> : (
              <ul className="mt-4 space-y-3">
                {topProducts.map((p, idx) => (
                  <li key={idx} className="flex items-center justify-between rounded-2xl bg-slate-50 px-4 py-3">
                    <span className="font-semibold text-slate-800">{idx + 1}. {p.name} <span className="font-normal text-slate-400">· {p.units} uds</span></span>
                    <span className="font-extrabold text-green-700">{money(p.profit)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className={cardCls}>
            <h2 className="font-bold text-slate-900">Stock por categoría</h2>
            {totalStock === 0 ? <p className="mt-3 text-sm text-slate-500">Sin stock registrado.</p> : (
              <div className="mt-5 flex flex-wrap items-center gap-6">
                <div className="relative h-40 w-40 shrink-0 rounded-full" style={{ background: donut }}>
                  <div className="absolute inset-8 flex items-center justify-center rounded-full bg-white text-center">
                    <div><p className="text-xl font-black">{totalStock}</p><p className="text-[10px] uppercase text-slate-400">unidades</p></div>
                  </div>
                </div>
                <ul className="space-y-2 text-sm">
                  {stockByCategory.map((c, idx) => (
                    <li key={c.name} className="flex items-center gap-2">
                      <span className="h-3 w-3 rounded-full" style={{ background: COLORS[idx % COLORS.length] }} />
                      <span className="font-medium text-slate-700">{c.name}</span>
                      <span className="text-slate-400">{c.units} · {Math.round((c.units / totalStock) * 100)}%</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          <section className={cardCls}>
            <h2 className="font-bold text-slate-900">Resumen rápido</h2>
            <ul className="mt-4 space-y-2.5 text-sm text-slate-600">
              <li>• Productos cargados: <b>{variants.length}</b></li>
              <li>• Unidades en stock: <b>{totalStock}</b></li>
              <li>• Ventas canceladas/devoluciones: <b>{sales.filter((s) => s.status === "CANCELADA" || s.status === "DEVOLUCION").length}</b></li>
              <li>• Margen bruto sobre ventas: <b>{totalSales ? `${Math.max(0, Math.round((profit / totalSales) * 100))}%` : "—"}</b></li>
            </ul>
            <p className="mt-4 rounded-2xl bg-green-50 p-4 text-sm text-green-800">💡 Exporta el CSV de ventas desde el botón superior para tu contabilidad.</p>
          </section>
        </div>
      )}
    </main>
  );
}
