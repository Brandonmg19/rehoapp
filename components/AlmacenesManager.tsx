"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import { PageHeader, cardCls, inputCls, labelCls, btnPrimary, money } from "@/components/ui";
import { useAuth } from "@/components/AuthGuard";

type Warehouse = { id: string; name: string; location: string | null; is_main: boolean };
type Variant = { id: string; product_id: string; sku_variant: string; variant_name: string | null; sale_price: number };
type Product = { id: string; name: string };
type Inv = { id: string; variant_id: string; warehouse_id: string; quantity: number; min_stock: number; batch_number: string | null };

export default function AlmacenesManager() {
  const { can } = useAuth();
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [variants, setVariants] = useState<Variant[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [inventory, setInventory] = useState<Inv[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");
  const [form, setForm] = useState({ name: "", location: "", is_main: false });
  const [editingId, setEditingId] = useState<string | null>(null);
  const [transfer, setTransfer] = useState({ variant_id: "", from_id: "", to_id: "", qty: "1" });

  const load = useCallback(async () => {
    setLoading(true);
    const [w, v, p, i] = await Promise.all([
      supabase.from("warehouses").select("*").order("name"),
      supabase.from("product_variants").select("*"),
      supabase.from("products").select("*"),
      supabase.from("inventory").select("*"),
    ]);
    const firstError = [w, v, p, i].find((r) => r.error)?.error;
    setError(firstError ? firstError.message : "");
    setWarehouses((w.data ?? []) as Warehouse[]);
    setVariants((v.data ?? []) as Variant[]);
    setProducts((p.data ?? []) as Product[]);
    setInventory((i.data ?? []) as Inv[]);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const stats = useMemo(() => {
    const map = new Map<string, { units: number; skus: number; value: number }>();
    warehouses.forEach((w) => map.set(w.id, { units: 0, skus: 0, value: 0 }));
    inventory.forEach((row) => {
      const s = map.get(row.warehouse_id); if (!s) return;
      s.units += row.quantity; s.skus += 1;
      const v = variants.find((x) => x.id === row.variant_id);
      s.value += row.quantity * Number(v?.sale_price ?? 0);
    });
    return map;
  }, [warehouses, inventory, variants]);

  const productName = (variantId: string) => {
    const v = variants.find((x) => x.id === variantId);
    const p = products.find((x) => x.id === v?.product_id);
    return `${p?.name ?? "Producto"} ${v?.variant_name ?? ""}`.trim();
  };

  async function saveWarehouse(e: React.FormEvent) {
    e.preventDefault(); setError(""); setOk("");
    const payload = { name: form.name.trim(), location: form.location || null, is_main: form.is_main };
    const res = editingId
      ? await supabase.from("warehouses").update(payload).eq("id", editingId)
      : await supabase.from("warehouses").insert(payload);
    if (res.error) { setError(res.error.message); return; }
    setOk(editingId ? "Almacén actualizado." : "Almacén creado.");
    setForm({ name: "", location: "", is_main: false }); setEditingId(null);
    await load();
  }

  async function deleteWarehouse(w: Warehouse) {
    if (!window.confirm(`¿Eliminar el almacén "${w.name}"? Su stock dejará de existir en esa ubicación.`)) return;
    const { error } = await supabase.from("warehouses").delete().eq("id", w.id);
    if (error) { setError(error.message); return; }
    setOk("Almacén eliminado."); await load();
  }

  async function doTransfer(e: React.FormEvent) {
    e.preventDefault(); setError(""); setOk("");
    const qty = parseInt(transfer.qty, 10);
    if (!transfer.variant_id || !transfer.from_id || !transfer.to_id) { setError("Elige producto, origen y destino."); return; }
    if (transfer.from_id === transfer.to_id) { setError("Origen y destino deben ser diferentes."); return; }
    if (!qty || qty < 1) { setError("La cantidad debe ser al menos 1."); return; }

    const origin = inventory.find((x) => x.variant_id === transfer.variant_id && x.warehouse_id === transfer.from_id);
    if (!origin || origin.quantity < qty) { setError("Stock insuficiente en el almacén de origen."); return; }

    const { error: e1 } = await supabase.from("inventory").update({ quantity: origin.quantity - qty }).eq("id", origin.id);
    if (e1) { setError(e1.message); return; }

    const dest = inventory.find((x) => x.variant_id === transfer.variant_id && x.warehouse_id === transfer.to_id);
    const res2 = dest
      ? await supabase.from("inventory").update({ quantity: dest.quantity + qty }).eq("id", dest.id)
      : await supabase.from("inventory").insert({ variant_id: transfer.variant_id, warehouse_id: transfer.to_id, quantity: qty, min_stock: origin.min_stock });
    if (res2.error) { setError(res2.error.message); return; }

    await supabase.from("inventory_logs").insert([
      { variant_id: transfer.variant_id, warehouse_id: transfer.from_id, type: "TRASPASO", quantity_change: -qty, reason: `Traspaso a ${warehouses.find((w) => w.id === transfer.to_id)?.name ?? ""}` },
      { variant_id: transfer.variant_id, warehouse_id: transfer.to_id, type: "TRASPASO", quantity_change: qty, reason: `Traspaso desde ${warehouses.find((w) => w.id === transfer.from_id)?.name ?? ""}` },
    ]);
    setOk(`Traspaso de ${qty} uds. realizado.`); await load();
  }

  return (
    <main className="p-6 md:p-8">
      <PageHeader title="Almacenes" description="Tus bodegas y sucursales: cuánto hay en cada una, cuánto vale y cómo mover stock entre ellas." />

      {error && <div className="mb-5 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">{error}</div>}
      {ok && <div className="mb-5 rounded-2xl border border-green-200 bg-green-50 px-4 py-3 text-sm font-medium text-green-700">{ok}</div>}

      {loading ? <p className="text-slate-500">Cargando almacenes…</p> : (
        <>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {warehouses.map((w) => {
              const s = stats.get(w.id) ?? { units: 0, skus: 0, value: 0 };
              return (
                <article key={w.id} className={`${cardCls} relative overflow-hidden`}>
                  <div className="absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-green-500 to-emerald-400" />
                  <div className="flex items-start justify-between">
                    <div>
                      <h2 className="text-lg font-bold text-slate-900">⬢ {w.name} {w.is_main && <span className="ml-1 rounded-full bg-green-100 px-2 py-0.5 text-[10px] font-bold uppercase text-green-700">Principal</span>}</h2>
                      <p className="text-sm text-slate-500">{w.location ?? "Sin ubicación"}</p>
                    </div>
                  </div>
                  <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-2xl bg-slate-50 p-3"><p className="text-lg font-extrabold">{s.units}</p><p className="text-[11px] uppercase text-slate-400">Unidades</p></div>
                    <div className="rounded-2xl bg-slate-50 p-3"><p className="text-lg font-extrabold">{s.skus}</p><p className="text-[11px] uppercase text-slate-400">SKUs</p></div>
                    <div className="rounded-2xl bg-green-50 p-3"><p className="text-lg font-extrabold text-green-700">{money(s.value)}</p><p className="text-[11px] uppercase text-slate-400">Valor</p></div>
                  </div>
                  <div className="mt-4 flex gap-2">
                    <button onClick={() => { setEditingId(w.id); setForm({ name: w.name, location: w.location ?? "", is_main: w.is_main }); window.scrollTo({ top: 0, behavior: "smooth" }); }} className="flex-1 rounded-xl bg-slate-900 px-3 py-2 text-sm font-semibold text-white">Editar</button>
                    <button onClick={() => deleteWarehouse(w)} className="flex-1 rounded-xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-600 hover:bg-red-100">Eliminar</button>
                  </div>
                </article>
              );
            })}
            {warehouses.length === 0 && <p className="rounded-3xl bg-white p-6 text-slate-500 shadow-sm md:col-span-2 xl:col-span-3">Aún no hay almacenes. Crea el primero en el formulario →</p>}
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            <form onSubmit={saveWarehouse} className={cardCls}>
              <h2 className="text-lg font-bold">{editingId ? "Editar almacén" : "Nuevo almacén"}</h2>
              <div className="mt-4 space-y-3">
                <div><label className={labelCls}>Nombre *</label><input required className={inputCls} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Ej. Bodega Central" /></div>
                <div><label className={labelCls}>Ubicación</label><input className={inputCls} value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} placeholder="Ciudad / dirección" /></div>
                <label className="flex items-center gap-2 text-sm font-medium text-slate-700"><input type="checkbox" checked={form.is_main} onChange={(e) => setForm({ ...form, is_main: e.target.checked })} className="h-4 w-4 accent-green-600" /> Es el almacén principal</label>
              </div>
              <div className="mt-5 flex gap-2">
                <button disabled={!can("almacenes", editingId ? "editar" : "crear")} className={btnPrimary}>{!can("almacenes", editingId ? "editar" : "crear") ? "🔒 Sin permiso" : editingId ? "Guardar cambios" : "Crear almacén"}</button>
                {editingId && <button type="button" onClick={() => { setEditingId(null); setForm({ name: "", location: "", is_main: false }); }} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold">Cancelar</button>}
              </div>
            </form>

            <form onSubmit={doTransfer} className={cardCls}>
              <h2 className="text-lg font-bold">⇄ Traspaso de stock</h2>
              <p className="mt-1 text-sm text-slate-500">Mueve unidades de un almacén a otro. El stock se resta y se suma automáticamente.</p>
              <div className="mt-4 space-y-3">
                <div><label className={labelCls}>Producto</label>
                  <select className={inputCls} value={transfer.variant_id} onChange={(e) => setTransfer({ ...transfer, variant_id: e.target.value })} required>
                    <option value="">Elige un producto…</option>
                    {variants.map((v) => <option key={v.id} value={v.id}>{productName(v.id)} — {v.sku_variant}</option>)}
                  </select></div>
                <div className="grid grid-cols-2 gap-3">
                  <div><label className={labelCls}>Desde</label>
                    <select className={inputCls} value={transfer.from_id} onChange={(e) => setTransfer({ ...transfer, from_id: e.target.value })} required>
                      <option value="">Origen…</option>{warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                    </select></div>
                  <div><label className={labelCls}>Hasta</label>
                    <select className={inputCls} value={transfer.to_id} onChange={(e) => setTransfer({ ...transfer, to_id: e.target.value })} required>
                      <option value="">Destino…</option>{warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                    </select></div>
                </div>
                <div><label className={labelCls}>Cantidad</label><input type="number" min="1" className={inputCls} value={transfer.qty} onChange={(e) => setTransfer({ ...transfer, qty: e.target.value })} /></div>
              </div>
              <button disabled={!can("almacenes", "editar")} className={`${btnPrimary} mt-5 w-full`}>{can("almacenes", "editar") ? "Hacer traspaso" : "🔒 Sin permiso para traspasar"}</button>
            </form>
          </div>
        </>
      )}
    </main>
  );
}
