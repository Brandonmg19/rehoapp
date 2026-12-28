"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import BarcodeScanner from "@/components/BarcodeScanner";
import { waLink, waMessages } from "@/lib/whatsapp";
import { useAuth } from "@/components/AuthGuard";
import { PageHeader, StatCard, StatusBadge, cardCls, inputCls, labelCls, btnPrimary, money } from "@/components/ui";

type Variant = { id: string; product_id: string; sku_variant: string; variant_name: string | null; sale_price: number; purchase_price: number };
type Product = { id: string; name: string; tax_rate: number };
type Inv = { id: string; variant_id: string; warehouse_id: string; quantity: number };
type Warehouse = { id: string; name: string; is_main: boolean };
type Sale = { id: string; invoice_number: number; grand_total: number; subtotal: number; tax_total: number; status: string; payment_method: string | null; warehouse_id: string | null; created_at: string; customer_id: string | null };
type Customer = { id: string; full_name: string };
type Line = { variant_id: string; label: string; qty: number; price: number; tax_rate: number };

export default function VentasManager() {
  const { can } = useAuth();
  const [variants, setVariants] = useState<Variant[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [inventory, setInventory] = useState<Inv[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");
  const [saving, setSaving] = useState(false);
  const [customer, setCustomer] = useState({ name: "", phone: "", address: "" });
  const [warehouseId, setWarehouseId] = useState("");
  const [payment, setPayment] = useState("Efectivo");
  const [status, setStatus] = useState("PAGADA");
  const [discountPct, setDiscountPct] = useState("0");
  const [pickVariant, setPickVariant] = useState("");
  const [pickQty, setPickQty] = useState("1");
  const [lines, setLines] = useState<Line[]>([]);
  const [showScanner, setShowScanner] = useState(false);
  const [lastSaleWa, setLastSaleWa] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const [v, p, i, w, s, c] = await Promise.all([
      supabase.from("product_variants").select("*"),
      supabase.from("products").select("*"),
      supabase.from("inventory").select("*"),
      supabase.from("warehouses").select("*").order("name"),
      supabase.from("sales").select("*").order("created_at", { ascending: false }).limit(30),
      supabase.from("customers").select("*"),
    ]);
    const firstError = [v, p, i, w, s, c].find((r) => r.error)?.error;
    setError(firstError ? firstError.message : "");
    setVariants((v.data ?? []) as Variant[]);
    setProducts((p.data ?? []) as Product[]);
    setInventory((i.data ?? []) as Inv[]);
    setWarehouses((w.data ?? []) as Warehouse[]);
    setSales((s.data ?? []) as Sale[]);
    setCustomers((c.data ?? []) as Customer[]);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!warehouseId && warehouses.length) {
      const main = warehouses.find((w) => w.is_main) ?? warehouses[0];
      setWarehouseId(main.id);
    }
  }, [warehouses, warehouseId]);

  const productOf = (variant: Variant) => products.find((p) => p.id === variant.product_id);
  const stockInWarehouse = (variantId: string) =>
    inventory.filter((x) => x.variant_id === variantId && x.warehouse_id === warehouseId).reduce((s, x) => s + x.quantity, 0);

  const totals = useMemo(() => {
    const subtotal = lines.reduce((s, l) => s + l.qty * l.price, 0);
    const discount = subtotal * (Number(discountPct) || 0) / 100;
    const tax = lines.reduce((s, l) => s + l.qty * l.price * (1 - (Number(discountPct) || 0) / 100) * (l.tax_rate / 100), 0);
    return { subtotal, discount, tax, total: subtotal - discount + tax };
  }, [lines, discountPct]);

  const monthTotal = sales.reduce((s, x) => s + Number(x.grand_total), 0);

  function addLine() {
    const variant = variants.find((v) => v.id === pickVariant);
    if (!variant) { setError("Elige un producto de la lista."); return; }
    const qty = parseInt(pickQty, 10);
    if (!qty || qty < 1) { setError("La cantidad debe ser al menos 1."); return; }
    const inCart = lines.filter((l) => l.variant_id === variant.id).reduce((s, l) => s + l.qty, 0);
    if (inCart + qty > stockInWarehouse(variant.id)) { setError(`Stock insuficiente: quedan ${stockInWarehouse(variant.id)} en este almacén.`); return; }
    const p = productOf(variant);
    setError("");
    setLines((prev) => {
      const existing = prev.find((l) => l.variant_id === variant.id);
      if (existing) return prev.map((l) => l.variant_id === variant.id ? { ...l, qty: l.qty + qty } : l);
      return [...prev, { variant_id: variant.id, label: `${p?.name ?? "Producto"} ${variant.variant_name ?? ""}`.trim(), qty, price: Number(variant.sale_price), tax_rate: Number(p?.tax_rate ?? 0) }];
    });
  }

  async function submitSale(e: React.FormEvent) {
    e.preventDefault(); setError(""); setOk(""); setSaving(true);
    try {
      if (!customer.name.trim()) throw new Error("Escribe el nombre del cliente.");
      if (lines.length === 0) throw new Error("Agrega al menos un producto a la venta.");
      if (!warehouseId) throw new Error("Elige el almacén desde donde se vende.");

      const { data: cust, error: ce } = await supabase.from("customers").insert({
        full_name: customer.name.trim(), phone: customer.phone || null, address: customer.address || null,
      }).select("id").single();
      if (ce) throw new Error(ce.message);

      const { data: sale, error: se } = await supabase.from("sales").insert({
        customer_id: cust.id, warehouse_id: warehouseId,
        subtotal: totals.subtotal, tax_total: totals.tax,
        grand_total: totals.total, status, payment_method: payment,
      }).select("id, invoice_number").single();
      if (se) throw new Error(se.message);

      const { error: ie } = await supabase.from("sale_items").insert(lines.map((l) => ({
        sale_id: sale.id, variant_id: l.variant_id, quantity: l.qty, price_at_sale: l.price, tax_at_sale: l.tax_rate,
      })));
      if (ie) throw new Error(ie.message);

      for (const line of lines) {
        const row = inventory.find((x) => x.variant_id === line.variant_id && x.warehouse_id === warehouseId);
        if (!row || row.quantity < line.qty) throw new Error(`Stock insuficiente para ${line.label}.`);
        const { error: ue } = await supabase.from("inventory").update({ quantity: row.quantity - line.qty }).eq("id", row.id);
        if (ue) throw new Error(ue.message);
        await supabase.from("inventory_logs").insert({ variant_id: line.variant_id, warehouse_id: warehouseId, type: "VENTA", quantity_change: -line.qty, reference_id: sale.id, reason: `Venta #${sale.invoice_number}` });
      }

      await supabase.from("delivery_notes").insert({ sale_id: sale.id, status: "PREPARANDO" });
      await supabase.from("documents").insert({ name: `Nota de venta #${sale.invoice_number}`, file_url: `/ventas/${sale.id}`, doc_type: "FACTURA", reference_id: sale.id });

      setOk(`Venta #${sale.invoice_number} creada por ${money(totals.total)}. Stock descontado y nota de entrega generada.`);
      setLastSaleWa(waLink(customer.phone, waMessages.venta(sale.invoice_number, totals.total)));
      setLines([]); setCustomer({ name: "", phone: "", address: "" }); setDiscountPct("0");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al registrar la venta.");
    } finally { setSaving(false); }
  }

  async function refundFromList(sale: Sale) {
    if (!window.confirm(`Registrar devolución de la venta #${sale.invoice_number} por ${money(sale.grand_total)}?\n\n• La mercadería vuelve al stock\n• El dinero se marca como reembolsado (${sale.payment_method ?? "pago original"})\n• La venta queda en el historial como DEVUELTA (no se elimina)`)) return;
    setError(""); setOk("");
    try {
      const { data: items, error: ie } = await supabase.from("sale_items").select("*").eq("sale_id", sale.id);
      if (ie) throw new Error(ie.message);
      for (const item of items ?? []) {
        const { data: invRows } = await supabase.from("inventory").select("*").eq("variant_id", item.variant_id).eq("warehouse_id", sale.warehouse_id ?? "");
        const row = invRows?.[0];
        if (row) await supabase.from("inventory").update({ quantity: row.quantity + item.quantity }).eq("id", row.id);
        else if (sale.warehouse_id) await supabase.from("inventory").insert({ variant_id: item.variant_id, warehouse_id: sale.warehouse_id, quantity: item.quantity, min_stock: 5 });
        await supabase.from("inventory_logs").insert({
          variant_id: item.variant_id, warehouse_id: sale.warehouse_id, type: "AJUSTE", quantity_change: item.quantity,
          reference_id: sale.id, reason: `Devolución venta #${sale.invoice_number} · reembolso ${money(sale.grand_total)} (${sale.payment_method ?? "pago original"})`,
        });
      }
      await supabase.from("documents").insert({ name: `Devolución venta #${sale.invoice_number} — reembolso ${money(sale.grand_total)}`, file_url: `/ventas/${sale.id}`, doc_type: "DEVOLUCION", reference_id: sale.id });
      const { error } = await supabase.from("sales").update({ status: "DEVOLUCION" }).eq("id", sale.id);
      if (error) throw new Error(error.message);
      setOk(`↩ Devolución de la venta #${sale.invoice_number} registrada: ${money(sale.grand_total)} reembolsados y stock devuelto.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al registrar la devolución.");
    }
  }

  const customerName = (id: string | null) => customers.find((c) => c.id === id)?.full_name ?? "Cliente";

  return (
    <main className="p-6 md:p-8">
      <PageHeader title="Ventas" description="Vende en segundos: elige los productos, cobra, descuenta el inventario y entrega la nota al cliente." />

      {error && <div className="mb-5 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">{error}</div>}
      {ok && <div className="mb-5 rounded-2xl border border-green-200 bg-green-50 px-4 py-3 text-sm font-medium text-green-700">{ok}</div>}
      {lastSaleWa && (
        <a href={lastSaleWa} target="_blank" rel="noreferrer" className="mb-5 flex items-center justify-center gap-2 rounded-2xl bg-[#25D366] px-4 py-3.5 font-bold text-white shadow-lg shadow-green-500/25 transition hover:brightness-95">
          💬 Avisar al cliente por WhatsApp
        </a>
      )}

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-3">
        <StatCard label="Ventas registradas" value={String(sales.length)} tone="blue" />
        <StatCard label="Total vendido (recientes)" value={money(monthTotal)} tone="green" />
        <StatCard label="En carrito" value={`${lines.length} producto(s)`} hint={lines.length ? `Total ${money(totals.total)}` : "Agrega productos abajo"} />
      </div>

      {loading ? <p className="text-slate-500">Cargando…</p> : (
        <div className="grid gap-6 xl:grid-cols-[1fr_420px]">
          <form onSubmit={submitSale} className={cardCls}>
            <h2 className="text-lg font-bold">🧾 Nueva nota de venta</h2>
            <div className="mt-4 grid gap-3 md:grid-cols-3">
              <div><label className={labelCls}>Cliente *</label><input className={inputCls} value={customer.name} onChange={(e) => setCustomer({ ...customer, name: e.target.value })} placeholder="Nombre" /></div>
              <div><label className={labelCls}>Teléfono</label><input className={inputCls} value={customer.phone} onChange={(e) => setCustomer({ ...customer, phone: e.target.value })} /></div>
              <div><label className={labelCls}>Dirección</label><input className={inputCls} value={customer.address} onChange={(e) => setCustomer({ ...customer, address: e.target.value })} /></div>
              <div><label className={labelCls}>Almacén</label>
                <select className={inputCls} value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)}>
                  <option value="">Elige…</option>{warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                </select></div>
              <div><label className={labelCls}>Forma de pago</label>
                <select className={inputCls} value={payment} onChange={(e) => setPayment(e.target.value)}>{["Efectivo", "Tarjeta", "Transferencia", "Bizum", "Crédito"].map((m) => <option key={m}>{m}</option>)}</select></div>
              <div><label className={labelCls}>Estado</label>
                <select className={inputCls} value={status} onChange={(e) => setStatus(e.target.value)}>{["PAGADA", "PENDIENTE", "PRESUPUESTO"].map((s) => <option key={s}>{s}</option>)}</select></div>
            </div>

            <div className="mt-6 rounded-3xl bg-slate-50 p-4">
              <p className="text-sm font-bold text-slate-800">Agregar productos</p>
              <div className="mt-3 grid gap-3 md:grid-cols-[1fr_110px_auto]">
                <select className={inputCls} value={pickVariant} onChange={(e) => setPickVariant(e.target.value)}>
                  <option value="">Elige un producto con stock…</option>
                  {variants.map((v) => <option key={v.id} value={v.id}>{productOf(v)?.name ?? "Producto"} {v.variant_name ?? ""} — {money(v.sale_price)} (stock {stockInWarehouse(v.id)})</option>)}
                </select>
                <input type="number" min="1" className={inputCls} value={pickQty} onChange={(e) => setPickQty(e.target.value)} />
                <button type="button" onClick={addLine} className={btnPrimary}>+ Agregar</button>
                <button type="button" onClick={() => setShowScanner(true)} className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white">📷 Escanear</button>
              </div>
              {variants.length === 0 && <p className="mt-2 text-sm text-slate-500">Todavía no hay productos. Créelos primero en <Link href="/inventario" className="font-bold text-green-700">Inventario</Link>.</p>}
            </div>

            {lines.length > 0 && (
              <ul className="mt-4 divide-y divide-slate-100">
                {lines.map((l) => (
                  <li key={l.variant_id} className="flex items-center justify-between py-3 text-sm">
                    <span><b>{l.label}</b> × {l.qty} · {money(l.price)} <span className="text-slate-400">(IVA {l.tax_rate}%)</span></span>
                    <span className="flex items-center gap-3"><b>{money(l.qty * l.price)}</b>
                      <button type="button" onClick={() => setLines(lines.filter((x) => x.variant_id !== l.variant_id))} className="rounded-lg bg-red-50 px-2 py-1 font-bold text-red-600">✕</button></span>
                  </li>
                ))}
              </ul>
            )}

            <div className="mt-5 space-y-1.5 rounded-2xl bg-slate-50 p-4 text-sm">
              <div className="flex justify-between"><span className="text-slate-500">Subtotal</span><span>{money(totals.subtotal)}</span></div>
              <div className="flex items-center justify-between"><span className="text-slate-500">Descuento %</span><input type="number" min="0" max="100" className="w-20 rounded-lg border border-slate-200 px-2 py-1 text-right" value={discountPct} onChange={(e) => setDiscountPct(e.target.value)} /></div>
              <div className="flex justify-between text-red-600"><span>Descuento</span><span>−{money(totals.discount)}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Impuesto</span><span>{money(totals.tax)}</span></div>
              <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-extrabold"><span>Total</span><span className="text-green-700">{money(totals.total)}</span></div>
            </div>

            <button disabled={saving || !can("ventas", "crear")} className="btn3d mt-5 w-full rounded-2xl bg-green-600 py-3.5 font-bold text-white shadow-lg shadow-green-600/25 transition hover:bg-green-700 disabled:opacity-50">
              {!can("ventas", "crear") ? "🔒 Sin permiso para vender" : saving ? "Registrando venta…" : `✓ Registrar venta · ${money(totals.total)}`}
            </button>
            <p className="mt-2 text-center text-xs text-slate-400">Las ventas registradas no se eliminan: si hay un error, cámbiala a “Devuelto” en Pedidos y el dinero queda registrado.</p>
          </form>

          <section className={cardCls}>
            <h2 className="text-lg font-bold">Ventas recientes</h2>
            {sales.length === 0 ? <p className="mt-3 text-sm text-slate-500">Sin ventas todavía.</p> : (
              <ul className="mt-3 space-y-3">
                {sales.slice(0, 12).map((s) => (
                  <li key={s.id} className="rounded-2xl bg-slate-50 p-4">
                    <div className="flex items-center justify-between">
                      <p className="font-bold">#{s.invoice_number} · {customerName(s.customer_id)}</p>
                      <span className="font-extrabold text-green-700">{money(s.grand_total)}</span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-400">{new Date(s.created_at).toLocaleString("es")} · {s.payment_method ?? ""}</p>
                    <div className="mt-2 flex items-center justify-between">
                      <StatusBadge text={s.status} />
                      <div className="flex gap-2">
                        <Link href={`/ventas/${s.id}`} className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white">Nota de venta</Link>
                        {(s.status === "PAGADA" || s.status === "PENDIENTE") && (
                          <button onClick={() => refundFromList(s)} className="rounded-lg bg-red-50 px-3 py-1.5 text-xs font-bold text-red-600 hover:bg-red-100">↩ Devolver</button>
                        )}
                        <Link href="/entregas" className="rounded-lg bg-green-600 px-3 py-1.5 text-xs font-semibold text-white">Entrega</Link>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      <BarcodeScanner
        open={showScanner}
        onClose={() => setShowScanner(false)}
        onDecode={(code) => {
          const found = variants.find((v) => v.sku_variant === code);
          if (!found) { setError(`Código "${code}" no está en tu inventario. Créalo primero en Inventario (botón Escanear) y luego vuelve a venderlo.`); }
          else {
            setPickVariant(found.id); setError("");
            const p = products.find((x) => x.id === found.product_id);
            setOk(`✓ Código ${code} reconocido: ${p?.name ?? "Producto"} ${found.variant_name ?? ""} listo — ajusta la cantidad y toca «+ Agregar».`);
          }
          setShowScanner(false);
        }}
      />
    </main>
  );
}
