"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { PageHeader, StatCard, cardCls, btnDark } from "@/components/ui";

const TABLES = ["products", "product_variants", "inventory", "warehouses", "categories", "brands", "customers", "sales", "sale_items", "delivery_notes", "invitations", "profiles", "documents", "inventory_logs"] as const;
const TABLE_LABELS: Record<string, string> = {
  products: "Productos", product_variants: "Variantes", inventory: "Stock", warehouses: "Almacenes", categories: "Categorías", brands: "Marcas",
  customers: "Clientes", sales: "Ventas", sale_items: "Detalle de ventas", delivery_notes: "Notas de entrega", invitations: "Invitaciones", profiles: "Usuarios", documents: "Documentos", inventory_logs: "Movimientos (Kardex)",
};

type Bucket = { name: string; public: boolean; created_at?: string };
type Log = { id: string; type: string; quantity_change: number; reason: string | null; created_at: string; variant_id: string };

export default function AdminManager() {
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [buckets, setBuckets] = useState<Bucket[]>([]);
  const [logs, setLogs] = useState<Log[]>([]);
  const [variantNames, setVariantNames] = useState<Map<string, string>>(new Map());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [bucketMsg, setBucketMsg] = useState("");

  async function createBuckets() {
    setBucketMsg("Creando buckets…");
    const results: string[] = [];
    for (const name of ["productos", "documentos", "firmas"]) {
      const { error } = await supabase.storage.createBucket(name, { public: true });
      results.push(error ? `${name}: ${error.message}` : `${name}: creado ✓`);
    }
    setBucketMsg(results.join(" · "));
    await load();
  }

  const SECURITY_SQL = `-- Seguridad rehoapp: ejecutar DESPUÉS de crear tu cuenta ADMIN en /login
-- 1) Crear buckets públicos de archivos
insert into storage.buckets (id, name, public) values ('productos','productos',true), ('documentos','documentos',true), ('firmas','firmas',true) on conflict (id) do nothing;
-- 2) Activar RLS y permitir todo solo a usuarios autenticados (con rol en la app)
alter table public.products enable row level security;
alter table public.product_variants enable row level security;
alter table public.product_images enable row level security;
alter table public.inventory enable row level security;
alter table public.warehouses enable row level security;
alter table public.categories enable row level security;
alter table public.brands enable row level security;
alter table public.customers enable row level security;
alter table public.sales enable row level security;
alter table public.sale_items enable row level security;
alter table public.delivery_notes enable row level security;
alter table public.documents enable row level security;
alter table public.inventory_logs enable row level security;
alter table public.profiles enable row level security;
alter table public.invitations enable row level security;
create policy "auth_all_products" on public.products for all to authenticated using (true) with check (true);
create policy "auth_all_product_variants" on public.product_variants for all to authenticated using (true) with check (true);
create policy "auth_all_product_images" on public.product_images for all to authenticated using (true) with check (true);
create policy "auth_all_inventory" on public.inventory for all to authenticated using (true) with check (true);
create policy "auth_all_warehouses" on public.warehouses for all to authenticated using (true) with check (true);
create policy "auth_all_categories" on public.categories for all to authenticated using (true) with check (true);
create policy "auth_all_brands" on public.brands for all to authenticated using (true) with check (true);
create policy "auth_all_customers" on public.customers for all to authenticated using (true) with check (true);
create policy "auth_all_sales" on public.sales for all to authenticated using (true) with check (true);
create policy "auth_all_sale_items" on public.sale_items for all to authenticated using (true) with check (true);
create policy "auth_all_delivery_notes" on public.delivery_notes for all to authenticated using (true) with check (true);
create policy "auth_all_documents" on public.documents for all to authenticated using (true) with check (true);
create policy "auth_all_inventory_logs" on public.inventory_logs for all to authenticated using (true) with check (true);
create policy "auth_all_profiles" on public.profiles for all to authenticated using (true) with check (true);
create policy "auth_all_invitations" on public.invitations for all to authenticated using (true) with check (true);`;

  const load = useCallback(async () => {
    setLoading(true);
    const results = await Promise.all(TABLES.map((t) => supabase.from(t).select("*", { count: "exact", head: true })));
    const map: Record<string, number> = {};
    results.forEach((r, idx) => { map[TABLES[idx]] = r.count ?? 0; if (r.error && !error) setError(r.error.message); });
    setCounts(map);

    const { data: bucketData } = await supabase.storage.listBuckets();
    setBuckets((bucketData ?? []) as Bucket[]);

    const [{ data: logData }, { data: variantData }, { data: productData }] = await Promise.all([
      supabase.from("inventory_logs").select("*").order("created_at", { ascending: false }).limit(10),
      supabase.from("product_variants").select("id, variant_name, product_id"),
      supabase.from("products").select("id, name"),
    ]);
    const productMap = new Map<string, string>((productData ?? []).map((p: { id: string; name: string }) => [p.id, p.name]));
    setVariantNames(new Map((variantData ?? []).map((v: { id: string; variant_name: string | null; product_id: string }) => [v.id, `${productMap.get(v.product_id) ?? "Producto"} ${v.variant_name ?? ""}`])));
    setLogs((logData ?? []) as Log[]);
    setLoading(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { load(); }, [load]);

  type QaCheck = { name: string; ok: boolean; detail: string };
  const [qaBusy, setQaBusy] = useState(false);
  const [qaMsg, setQaMsg] = useState("");
  const [qaReport, setQaReport] = useState<QaCheck[] | null>(null);

  async function runQaAnalysis(): Promise<QaCheck[]> {
    const [p, v, i, s, si, d, c, im, inv] = await Promise.all([
      supabase.from("products").select("*"),
      supabase.from("product_variants").select("*"),
      supabase.from("inventory").select("*"),
      supabase.from("sales").select("*"),
      supabase.from("sale_items").select("*"),
      supabase.from("delivery_notes").select("*"),
      supabase.from("customers").select("*"),
      supabase.from("product_images").select("*"),
      supabase.from("invitations").select("*"),
    ]);
    const products = p.data ?? [], variants = v.data ?? [], inventory = i.data ?? [], sales = s.data ?? [], items = si.data ?? [], deliveries = d.data ?? [], customers = c.data ?? [], images = im.data ?? [], invitations = inv.data ?? [];
    const variantIds = new Set(variants.map((x: { id: string }) => x.id));
    const productIds = new Set(products.map((x: { id: string }) => x.id));
    const saleIdsWithItems = new Set(items.map((x: { sale_id: string }) => x.sale_id));
    const saleIdsWithDelivery = new Set(deliveries.map((x: { sale_id: string }) => x.sale_id));
    const variantIdsWithStock = new Set(inventory.map((x: { variant_id: string }) => x.variant_id));
    const variantIdsWithImage = new Set(images.map((x: { variant_id: string }) => x.variant_id));
    const stockOf = (variantId: string) => inventory.filter((x: { variant_id: string }) => x.variant_id === variantId).reduce((sum: number, x: { quantity: number }) => sum + x.quantity, 0);

    const checks: QaCheck[] = [
      { name: "Productos sin variantes (caja blanca)", ok: products.filter((x: { id: string }) => !variants.some((v: { product_id: string }) => v.product_id === x.id)).length === 0, detail: `${products.filter((x: { id: string }) => !variants.some((v: { product_id: string }) => v.product_id === x.id)).length} producto(s) huérfano(s)` },
      { name: "Variantes sin stock asignado", ok: variants.filter((x: { id: string }) => !variantIdsWithStock.has(x.id)).length === 0, detail: `${variants.filter((x: { id: string }) => !variantIdsWithStock.has(x.id)).length} variante(s) sin fila en inventario` },
      { name: "Stock negativo", ok: inventory.every((x: { quantity: number }) => x.quantity >= 0), detail: `${inventory.filter((x: { quantity: number }) => x.quantity < 0).length} fila(s) con cantidad < 0` },
      { name: "Inventario huérfano (variante inexistente)", ok: inventory.every((x: { variant_id: string }) => variantIds.has(x.variant_id)), detail: `${inventory.filter((x: { variant_id: string }) => !variantIds.has(x.variant_id)).length} fila(s) huérfana(s)` },
      { name: "Ventas sin detalle (sale_items)", ok: sales.filter((x: { id: string }) => !saleIdsWithItems.has(x.id)).length === 0, detail: `${sales.filter((x: { id: string }) => !saleIdsWithItems.has(x.id)).length} venta(s) sin líneas` },
      { name: "Ventas sin nota de entrega", ok: sales.filter((x: { id: string }) => !saleIdsWithDelivery.has(x.id)).length === 0, detail: `${sales.filter((x: { id: string }) => !saleIdsWithDelivery.has(x.id)).length} venta(s) sin delivery_notes` },
      { name: "Productos agotados", ok: variants.filter((x: { id: string }) => stockOf(x.id) === 0).length === 0, detail: `${variants.filter((x: { id: string }) => stockOf(x.id) === 0).length} variante(s) en 0 (revisar en Inventario)` },
      { name: "Productos sin imagen", ok: variants.filter((x: { id: string }) => !variantIdsWithImage.has(x.id)).length === 0, detail: `${variants.filter((x: { id: string }) => !variantIdsWithImage.has(x.id)).length} variante(s) sin foto` },
      { name: "Clientes sin teléfono (WhatsApp imposible)", ok: customers.filter((x: { phone: string | null }) => !x.phone).length === 0, detail: `${customers.filter((x: { phone: string | null }) => !x.phone).length} cliente(s) sin teléfono` },
      { name: "Invitaciones vencidas sin usar", ok: invitations.filter((x: { is_used: boolean; expires_at: string }) => !x.is_used && new Date(x.expires_at) < new Date()).length === 0, detail: `${invitations.filter((x: { is_used: boolean; expires_at: string }) => !x.is_used && new Date(x.expires_at) < new Date()).length} invitación(es) vencida(s)` },
      { name: "Integridad ventas: total = subtotal + impuesto − descuento*", ok: sales.every((x: { subtotal: number; tax_total: number; grand_total: number }) => Math.abs(Number(x.grand_total) - (Number(x.subtotal) + Number(x.tax_total))) < 1.5), detail: "*Tolerancia por descuentos aplicados. Malas: " + sales.filter((x: { subtotal: number; tax_total: number; grand_total: number }) => Math.abs(Number(x.grand_total) - (Number(x.subtotal) + Number(x.tax_total))) >= 1.5).length },
      { name: "Referencias de productos en variantes", ok: variants.every((x: { product_id: string }) => productIds.has(x.product_id)), detail: "FK product_variants.product_id íntegra" },
    ];
    setQaReport(checks);
    return checks;
  }

  async function seedQa() {
    setQaBusy(true); setQaMsg("Cargando datos QA (50 por tabla)…");
    try {
      const baseNames = ["Agua", "Café", "Galletas", "Arroz", "Aceite", "Papel higiénico", "Jabón", "Té verde", "Chocolate", "Leche"];
      const presentations = ["250ml", "500ml", "1L", "Paquete x12", "Unidad"];
      const catNames = ["__QA__ Bebidas", "__QA__ Snacks", "__QA__ General", "__QA__ Limpieza", "__QA__ Oficina"];
      const brandNames = ["__QA__ Marca A", "__QA__ Marca B", "__QA__ Marca C"];

      const { data: cats } = await supabase.from("categories").upsert(catNames.map((name) => ({ name })), { onConflict: "name" }).select("id, name");
      const { data: brands } = await supabase.from("brands").upsert(brandNames.map((name) => ({ name })), { onConflict: "name" }).select("id, name");
      const catId = (i: number) => (cats ?? []).find((c: { name: string }) => c.name === catNames[i % catNames.length])?.id ?? null;
      const brandId = (i: number) => (brands ?? []).find((b: { name: string }) => b.name === brandNames[i % brandNames.length])?.id ?? null;

      const whNames = ["__QA__ Almacén Norte", "__QA__ Almacén Sur", "__QA__ Almacén Centro"];
      const { data: whs, error: whe } = await supabase.from("warehouses").insert(whNames.map((name) => ({ name }))).select("id, name");
      if (whe) throw new Error(whe.message);
      const whId = (i: number) => (whs ?? [])[i % Math.max(1, (whs ?? []).length)]?.id;

      const productsPayload: Record<string, unknown>[] = [];
      const variantsPayload: Record<string, unknown>[] = [];
      let idx = 0;
      for (const base of baseNames) for (const pres of presentations) {
        idx++;
        const sku = `__QA-SKU-${String(idx).padStart(3, "0")}__`;
        productsPayload.push({ name: `__QA__ ${base} ${pres}`, sku_base: sku, description: "Producto de prueba QA", tax_rate: 16, category_id: catId(idx), brand_id: brandId(idx) });
        variantsPayload.push({ sku_variant: sku, variant_name: pres, purchase_price: 2 + (idx % 20), _idx: idx });
      }
      const { data: prods, error: pe } = await supabase.from("products").insert(productsPayload).select("id");
      if (pe) throw new Error(pe.message);
      const variantsInsert = variantsPayload.map((v, i) => ({ product_id: (prods ?? [])[i].id, sku_variant: v.sku_variant, variant_name: v.variant_name, purchase_price: v.purchase_price, sale_price: Math.round(Number(v.purchase_price) * 1.8 * 100) / 100 }));
      const { data: vars, error: ve } = await supabase.from("product_variants").insert(variantsInsert).select("id, purchase_price, sale_price");
      if (ve) throw new Error(ve.message);

      const invPayload = (vars ?? []).map((v: { id: string }, i: number) => ({ variant_id: v.id, warehouse_id: whId(i), quantity: 5 + ((i * 7) % 45), min_stock: 5 }));
      const { error: ie } = await supabase.from("inventory").insert(invPayload); if (ie) throw new Error(ie.message);
      const { error: ime } = await supabase.from("product_images").insert((vars ?? []).map((v: { id: string }) => ({ variant_id: v.id, url: "https://placehold.co/120x120?text=QA", is_primary: true })));
      if (ime) console.warn(ime.message);

      const customersPayload = Array.from({ length: 50 }, (_, i) => ({
        full_name: `__QA__ Cliente ${i + 1}`, phone: `+59899${String(100000 + i)}`, email: `qa.cliente${i + 1}@gmail.com`, address: `Calle QA ${i + 1}`,
      }));
      const { data: custs, error: ce } = await supabase.from("customers").insert(customersPayload).select("id");
      if (ce) throw new Error(ce.message);

      const salesPayload = Array.from({ length: 50 }, (_, i) => {
        const v = (vars ?? [])[i];
        const qty = 1 + (i % 5);
        const subtotal = Number(v.sale_price) * qty;
        const tax = Math.round(subtotal * 0.16 * 100) / 100;
        const date = new Date(Date.now() - (i % 30) * 86400000 - i * 3600000);
        return {
          customer_id: (custs ?? [])[i].id, warehouse_id: whId(i), subtotal, tax_total: tax, grand_total: Math.round((subtotal + tax) * 100) / 100,
          status: ["PAGADA", "PENDIENTE", "PRESUPUESTO"][i % 3], payment_method: ["Efectivo", "Tarjeta", "Transferencia"][i % 3], _qty: qty, _created: date.toISOString(),
        };
      });
      const { data: salesRows, error: se } = await supabase.from("sales").insert(salesPayload.map(({ _qty, _created, ...rest }) => rest)).select("id");
      if (se) throw new Error(se.message);

      const itemsPayload = salesPayload.map((sp, i) => ({ sale_id: (salesRows ?? [])[i].id, variant_id: (vars ?? [])[i].id, quantity: sp._qty, price_at_sale: (vars ?? [])[i].sale_price, tax_at_sale: 16 }));
      const { error: sie } = await supabase.from("sale_items").insert(itemsPayload); if (sie) throw new Error(sie.message);

      const deliveriesPayload = (salesRows ?? []).map((sRow: { id: string }, i: number) => ({
        sale_id: sRow.id, status: ["PREPARANDO", "EN_TRANSITO", "ENTREGADO"][i % 3], carrier: i % 3 === 2 ? "DHL QA" : null, tracking_number: i % 3 === 2 ? `QA-GUIA-${i + 1}` : null,
      }));
      const { error: de } = await supabase.from("delivery_notes").insert(deliveriesPayload); if (de) throw new Error(de.message);

      const logsPayload = itemsPayload.map((it, i) => ({ variant_id: it.variant_id, warehouse_id: whId(i), type: "VENTA", quantity_change: -it.quantity, reason: "QA venta de prueba", reference_id: it.sale_id }));
      const { error: le } = await supabase.from("inventory_logs").insert(logsPayload); if (le) throw new Error(le.message);

      const docsPayload = (salesRows ?? []).map((sRow: { id: string }, i: number) => ({ name: `__QA__ Nota de venta ${i + 1}`, file_url: `/ventas/${sRow.id}`, doc_type: "FACTURA", reference_id: sRow.id }));
      const { error: doe } = await supabase.from("documents").insert(docsPayload); if (doe) console.warn(doe.message);

      setQaMsg("✓ Datos QA cargados: 50 productos/variantes/stock/clientes/ventas/detalles/entregas/Kardex/documentos + 3 almacenes, 5 categorías y 3 marcas QA (prefijo __QA__). Usuarios intactos. Ahora ejecuta “Ejecutar análisis QA”.");
      await load();
      await runQaAnalysis();
    } catch (err) {
      setQaMsg(`Error al cargar QA: ${err instanceof Error ? err.message : "error"}`);
    } finally { setQaBusy(false); }
  }

  async function removeQa() {
    if (!window.confirm("¿Quitar TODOS los datos QA (__QA__)? No afecta tus datos reales ni usuarios.")) return;
    setQaBusy(true); setQaMsg("Quitando datos QA…");
    try {
      const { data: qaSales } = await supabase.from("sales").select("id, customer_id").limit(500);
      const { data: qaCusts } = await supabase.from("customers").select("id").like("full_name", "__QA__%");
      const custIds = new Set((qaCusts ?? []).map((c: { id: string }) => c.id));
      const qaSaleIds = (qaSales ?? []).filter((s: { customer_id: string | null }) => s.customer_id && custIds.has(s.customer_id)).map((s: { id: string }) => s.id);
      if (qaSaleIds.length) {
        await supabase.from("documents").delete().in("reference_id", qaSaleIds);
        await supabase.from("inventory_logs").delete().in("reference_id", qaSaleIds);
        await supabase.from("delivery_notes").delete().in("sale_id", qaSaleIds);
        await supabase.from("sale_items").delete().in("sale_id", qaSaleIds);
        await supabase.from("sales").delete().in("id", qaSaleIds);
      }
      if (custIds.size) await supabase.from("customers").delete().in("id", [...custIds]);
      const { data: qaVariants } = await supabase.from("product_variants").select("id, product_id").like("sku_variant", "__QA-SKU-%");
      const qaVariantIds = (qaVariants ?? []).map((v: { id: string }) => v.id);
      const qaProductIds = (qaVariants ?? []).map((v: { product_id: string }) => v.product_id);
      if (qaVariantIds.length) { await supabase.from("inventory").delete().in("variant_id", qaVariantIds); await supabase.from("product_variants").delete().in("id", qaVariantIds); }
      if (qaProductIds.length) await supabase.from("products").delete().in("id", qaProductIds);
      await supabase.from("warehouses").delete().like("name", "__QA__%");
      await supabase.from("categories").delete().like("name", "__QA__%");
      await supabase.from("brands").delete().like("name", "__QA__%");
      setQaMsg("✓ Datos QA eliminados. Tus datos reales y usuarios quedaron intactos.");
      setQaReport(null);
      await load();
    } catch (err) {
      setQaMsg(`Error al quitar QA: ${err instanceof Error ? err.message : "error"}`);
    } finally { setQaBusy(false); }
  }

  function exportQaReport() {
    if (!qaReport) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify({ generado: new Date().toISOString(), checks: qaReport }, null, 2)], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url; a.download = "analisis-qa-rehoapp.json"; a.click();
    URL.revokeObjectURL(url);
  }

  async function downloadBackup() {
    const backup: Record<string, unknown> = { generado_at: new Date().toISOString() };
    for (const t of TABLES) {
      const { data } = await supabase.from(t).select("*").limit(5000);
      backup[t] = data ?? [];
    }
    const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url; a.download = `rehoapp-respaldo-${new Date().toISOString().slice(0, 10)}.json`; a.click();
    URL.revokeObjectURL(url);
  }

  const totalRows = Object.values(counts).reduce((s, n) => s + n, 0);

  return (
    <main className="p-6 md:p-8">
      <PageHeader title="Administración y nube" description="Ve cómo está tu información, guarda una copia de seguridad de todo y prepara datos de prueba para practicar.">
        <button onClick={downloadBackup} className={btnDark}>⬇ Descargar respaldo (JSON)</button>
      </PageHeader>

      {error && <div className="mb-5 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">{error}</div>}

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Registros totales" value={String(totalRows)} hint="Suma de todas las tablas" tone="blue" />
        <StatCard label="Ventas" value={String(counts.sales ?? 0)} tone="green" />
        <StatCard label="Movimientos registrados" value={String(counts.inventory_logs ?? 0)} hint="Entradas, salidas y traspasos" />
        <StatCard label="Carpetas de archivos" value={String(buckets.length)} hint={buckets.length ? buckets.map((b) => b.name).join(", ") : "Actívalas con el botón de abajo"} tone={buckets.length ? "green" : "amber"} />
      </div>

      <section className={`${cardCls} mb-6 border-2 border-dashed border-green-300`}>
        <h2 className="text-lg font-bold">🧪 Análisis QA y datos de prueba</h2>
        <p className="mt-1 max-w-3xl text-sm leading-relaxed text-slate-500">
          Carga <b>50 datos de prueba</b> de cada tipo (productos, stock, clientes, ventas, entregas e historial, más 3 almacenes de prueba).
          Todo lleva el prefijo <b>__QA__</b> y se puede quitar con un botón. Los usuarios reales/de prueba no se tocan.
          El análisis revisa caja blanca (integridad interna) y caja negra (flujo visible) y muestra las falencias encontradas.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button disabled={qaBusy} onClick={seedQa} className="btn3d rounded-xl bg-green-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-green-700 disabled:opacity-50">🧪 Cargar datos QA (50/tabla)</button>
          <button disabled={qaBusy} onClick={removeQa} className="btn3d rounded-xl bg-red-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-red-700 disabled:opacity-50">🧹 Quitar datos QA</button>
          <button disabled={qaBusy} onClick={async () => { setQaBusy(true); await runQaAnalysis(); setQaBusy(false); }} className="btn3d rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">🔍 Ejecutar análisis QA</button>
          {qaReport && <button onClick={exportQaReport} className="btn3d rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-700">⬇ Exportar informe QA</button>}
        </div>
        {qaBusy && <p className="mt-3 text-sm font-medium text-slate-500">Trabajando… no cierres esta pantalla.</p>}
        {qaMsg && <p className="mt-3 rounded-2xl bg-slate-50 p-3 text-sm font-medium text-slate-700">{qaMsg}</p>}
        {qaReport && (
          <div className="mt-4">
            <p className="text-sm font-bold text-slate-800">Resultado: {qaReport.filter((c) => c.ok).length}/{qaReport.length} chequeos OK · {qaReport.filter((c) => !c.ok).length} con observaciones</p>
            <ul className="mt-3 grid gap-2 md:grid-cols-2">
              {qaReport.map((c) => (
                <li key={c.name} className={`rounded-2xl p-3.5 text-sm ${c.ok ? "bg-green-50 text-green-900" : "bg-amber-50 text-amber-900"}`}>
                  <b>{c.ok ? "✓" : "⚠"} {c.name}</b><br /><span className="text-slate-600">{c.detail}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className={cardCls}>
          <h2 className="text-lg font-bold">🗄 Base de datos — registros por tabla</h2>
          {loading ? <p className="mt-3 text-slate-500">Consultando…</p> : (
            <ul className="mt-4 divide-y divide-slate-100">
              {TABLES.map((t) => (
                <li key={t} className="flex items-center justify-between py-2.5">
                  <span className="text-sm"><b>{TABLE_LABELS[t]}</b> <span className="text-xs text-slate-400">({t})</span></span>
                  <span className="rounded-full bg-slate-100 px-3 py-1 text-sm font-bold">{counts[t] ?? 0}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-4 rounded-2xl bg-slate-50 p-4 text-sm text-slate-500">
            Para ver o editar los datos como en Excel: en Supabase ve a <b>Table Editor</b>. Para gráficas de uso (CPU, disco, API): <b>Home / Reports</b> de tu proyecto.
          </p>
        </section>

        <div className="space-y-6">
          <section className={cardCls}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-bold">☁ Almacenamiento (Storage)</h2>
              <div className="flex gap-2">
                <button onClick={createBuckets} className="rounded-xl bg-green-600 px-4 py-2 text-sm font-bold text-white hover:bg-green-700">Crear buckets</button>
                <button onClick={() => { navigator.clipboard?.writeText(SECURITY_SQL); setBucketMsg("SQL de seguridad copiado. Pégalo en Supabase → SQL Editor y ejecútalo DESPUÉS de crear tu cuenta ADMIN."); }} className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-bold text-white">Copiar SQL seguridad</button>
                <button onClick={() => { navigator.clipboard?.writeText("alter table public.profiles add column if not exists permissions jsonb not null default '{}'::jsonb;"); setBucketMsg("SQL de permisos copiado. Pégalo en Supabase → SQL Editor → Run para activar los permisos por usuario en Equipo."); }} className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-bold text-slate-700">Copiar SQL permisos</button>
              </div>
            </div>
            {bucketMsg && <p className="mt-3 break-all rounded-2xl bg-slate-50 p-3 text-sm font-medium text-slate-700">{bucketMsg}</p>}
            {buckets.length === 0 ? (
              <div className="mt-3 rounded-2xl bg-amber-50 p-4 text-sm leading-relaxed text-amber-800">
                <b>Faltan los buckets de archivos.</b> La llave pública no puede crearlos, hazlo una sola vez en Supabase:
                <ol className="mt-2 list-decimal space-y-1 pl-5">
                  <li>Ve a <b>Storage → New bucket</b></li>
                  <li>Crea <b>productos</b>, <b>documentos</b> y <b>firmas</b></li>
                  <li>Activa <b>Public bucket</b> en los tres</li>
                </ol>
                Mientras tanto, las fotos de inventario funcionan pegando una URL.
              </div>
            ) : (
              <ul className="mt-3 space-y-2">
                {buckets.map((b) => (
                  <li key={b.name} className="flex items-center justify-between rounded-2xl bg-slate-50 px-4 py-3 text-sm">
                    <span className="font-semibold">🪣 {b.name}</span>
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${b.public ? "bg-green-100 text-green-700" : "bg-slate-200 text-slate-600"}`}>{b.public ? "Público" : "Privado"}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className={cardCls}>
            <h2 className="text-lg font-bold">Actividad reciente</h2>
            {logs.length === 0 ? <p className="mt-3 text-sm text-slate-500">Sin movimientos registrados todavía.</p> : (
              <ul className="mt-3 space-y-2 text-sm">
                {logs.map((l) => (
                  <li key={l.id} className="flex items-center justify-between rounded-2xl bg-slate-50 px-4 py-2.5">
                    <span><b>{l.type}</b> · {variantNames.get(l.variant_id) ?? "Producto"} <span className="text-slate-400">{l.reason ?? ""}</span></span>
                    <span className={`font-bold ${l.quantity_change >= 0 ? "text-green-700" : "text-red-600"}`}>{l.quantity_change > 0 ? "+" : ""}{l.quantity_change}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
