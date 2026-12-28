"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { waLink, waMessages } from "@/lib/whatsapp";
import { PageHeader, StatCard, StatusBadge, cardCls, money } from "@/components/ui";

type Sale = { id: string; invoice_number: number; grand_total: number; status: string; payment_method: string | null; customer_id: string | null; warehouse_id: string | null; created_at: string };
type Customer = { id: string; full_name: string; phone: string | null };
type Delivery = { sale_id: string; status: string };

const FLOW = ["PRESUPUESTO", "PENDIENTE", "PAGADA", "CANCELADA", "DEVOLUCION"] as const;

export default function PedidosManager() {
  const [sales, setSales] = useState<Sale[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [deliveries, setDeliveries] = useState<Delivery[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");
  const [filter, setFilter] = useState<string>("todos");

  const load = useCallback(async () => {
    setLoading(true);
    const [s, c, d] = await Promise.all([
      supabase.from("sales").select("*").order("created_at", { ascending: false }),
      supabase.from("customers").select("*"),
      supabase.from("delivery_notes").select("sale_id, status"),
    ]);
    const firstError = [s, c, d].find((r) => r.error)?.error;
    setError(firstError ? firstError.message : "");
    setSales((s.data ?? []) as Sale[]);
    setCustomers((c.data ?? []) as Customer[]);
    setDeliveries((d.data ?? []) as Delivery[]);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const customerName = (id: string | null) => customers.find((c) => c.id === id)?.full_name ?? "Cliente";
  const deliveryOf = (saleId: string) => deliveries.find((d) => d.sale_id === saleId);
  const filtered = useMemo(() => sales.filter((s) => filter === "todos" || s.status === filter), [sales, filter]);
  const pendingTotal = sales.filter((s) => s.status === "PENDIENTE").reduce((sum, s) => sum + Number(s.grand_total), 0);

  async function refundSale(sale: Sale) {
    // Devuelve la mercadería al stock y registra el reembolso del dinero. La venta NO se elimina.
    const { data: items, error: ie } = await supabase.from("sale_items").select("*").eq("sale_id", sale.id);
    if (ie) throw new Error(ie.message);
    for (const item of items ?? []) {
      const { data: invRows } = await supabase.from("inventory").select("*").eq("variant_id", item.variant_id).eq("warehouse_id", sale.warehouse_id ?? "");
      const row = invRows?.[0];
      if (row) {
        const { error } = await supabase.from("inventory").update({ quantity: row.quantity + item.quantity }).eq("id", row.id);
        if (error) throw new Error(error.message);
      } else if (sale.warehouse_id) {
        const { error } = await supabase.from("inventory").insert({ variant_id: item.variant_id, warehouse_id: sale.warehouse_id, quantity: item.quantity, min_stock: 5 });
        if (error) throw new Error(error.message);
      }
      await supabase.from("inventory_logs").insert({
        variant_id: item.variant_id, warehouse_id: sale.warehouse_id, type: "AJUSTE",
        quantity_change: item.quantity, reference_id: sale.id,
        reason: `Devolución venta #${sale.invoice_number} · reembolso ${money(sale.grand_total)} (${sale.payment_method ?? "pago original"})`,
      });
    }
    await supabase.from("documents").insert({
      name: `Devolución venta #${sale.invoice_number} — reembolso ${money(sale.grand_total)}`,
      file_url: `/ventas/${sale.id}`, doc_type: "DEVOLUCION", reference_id: sale.id,
    });
    const { error } = await supabase.from("sales").update({ status: "DEVOLUCION" }).eq("id", sale.id);
    if (error) throw new Error(error.message);
  }

  async function changeStatus(sale: Sale, next: string) {
    setError(""); setOk("");
    try {
      if (next === "DEVOLUCION") {
        if (sale.status === "DEVOLUCION") return;
        if (!window.confirm(`Registrar devolución de la venta #${sale.invoice_number} por ${money(sale.grand_total)}?\n\n• La mercadería vuelve al stock del almacén\n• El dinero se marca como reembolsado (${sale.payment_method ?? "pago original"})\n• La venta queda guardada en el historial como DEVUELTA (no se elimina)`)) return;
        await refundSale(sale);
        setOk(`↩ Devolución registrada: ${money(sale.grand_total)} reembolsados al cliente y stock devuelto al almacén. La venta #${sale.invoice_number} quedó en el historial como DEVOLUCIÓN.`);
      } else {
        if (next === "CANCELADA" && !window.confirm(`¿Cancelar el pedido #${sale.invoice_number}? Si ya fue pagado, usa “DEVOLUCION” para devolver dinero y stock.`)) return;
        const { error } = await supabase.from("sales").update({ status: next }).eq("id", sale.id);
        if (error) { setError(error.message); return; }
        setOk(`Pedido #${sale.invoice_number} ahora está "${next}".`);
      }
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al cambiar el estado.");
    }
  }

  return (
    <main className="p-6 md:p-8">
      <PageHeader title="Pedidos" description="Todas tus órdenes en un solo lugar: presupuesto → pendiente → pagada, con su estado de entrega.">
        <Link href="/ventas" className="rounded-2xl bg-green-600 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-green-600/25 hover:bg-green-700">+ Nuevo pedido / venta</Link>
      </PageHeader>

      {error && <div className="mb-5 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">{error}</div>}
      {ok && <div className="mb-5 rounded-2xl border border-green-200 bg-green-50 px-4 py-3 text-sm font-medium text-green-700">{ok}</div>}

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Pedidos totales" value={String(sales.length)} tone="blue" />
        <StatCard label="Presupuestos" value={String(sales.filter((s) => s.status === "PRESUPUESTO").length)} hint="Todavía sin cerrar" />
        <StatCard label="Pendientes de cobro" value={String(sales.filter((s) => s.status === "PENDIENTE").length)} hint={`${money(pendingTotal)} por cobrar`} tone="amber" />
        <StatCard label="Pagados" value={String(sales.filter((s) => s.status === "PAGADA").length)} tone="green" />
      </div>

      <div className="mb-5 flex flex-wrap gap-2">
        {["todos", ...FLOW].map((s) => (
          <button key={s} onClick={() => setFilter(s)} className={`rounded-full px-4 py-2 text-sm font-semibold ${filter === s ? "bg-slate-900 text-white" : "bg-white text-slate-600 shadow-sm"}`}>
            {s === "todos" ? "Todos" : s}
          </button>
        ))}
      </div>

      {loading ? <p className="text-slate-500">Cargando pedidos…</p> : filtered.length === 0 ? (
        <p className={`${cardCls} text-slate-500`}>No hay pedidos en este estado. Crea el primero desde <Link href="/ventas" className="font-bold text-green-700">Ventas</Link>.</p>
      ) : (
        <div className="space-y-3">
          {filtered.map((sale) => {
            const delivery = deliveryOf(sale.id);
            return (
              <article key={sale.id} className="flex flex-col gap-3 rounded-3xl border border-slate-100 bg-white p-5 shadow-sm lg:flex-row lg:items-center">
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-slate-900">#{sale.invoice_number} · {customerName(sale.customer_id)}</p>
                  <p className="text-sm text-slate-500">{new Date(sale.created_at).toLocaleString("es")} · {sale.payment_method ?? ""}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <StatusBadge text={sale.status} />
                    <span className="text-slate-400">→</span>
                    {delivery ? <StatusBadge text={delivery.status} /> : <span className="rounded-full bg-slate-100 px-3 py-1 text-[11px] font-bold uppercase text-slate-500">Sin entrega</span>}
                  </div>
                </div>
                <p className="text-xl font-extrabold text-slate-900">{money(sale.grand_total)}</p>
                <div className="flex flex-wrap items-center gap-2">
                  <select defaultValue="" onChange={(e) => { if (e.target.value) changeStatus(sale, e.target.value); e.target.value = ""; }} className="rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold">
                    <option value="">Cambiar estado…</option>
                    {FLOW.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                  <Link href={`/ventas/${sale.id}`} className="rounded-xl bg-slate-900 px-3 py-2 text-sm font-semibold text-white">Nota</Link>
                  <Link href="/entregas" className="rounded-xl bg-green-600 px-3 py-2 text-sm font-semibold text-white">Entrega</Link>
                  {(() => {
                    const phone = customers.find((c) => c.id === sale.customer_id)?.phone;
                    const link = waLink(phone, waMessages.pedido(sale.invoice_number, sale.status, sale.grand_total));
                    return link ? <a href={link} target="_blank" rel="noreferrer" className="rounded-xl bg-[#25D366] px-3 py-2 text-sm font-bold text-white">💬 WhatsApp</a> : null;
                  })()}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </main>
  );
}
