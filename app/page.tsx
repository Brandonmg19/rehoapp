import Link from "next/link";
import { createSupabaseServer } from "@/lib/supabase-server";
import AuthGuard from "@/components/AuthGuard";
import { connection } from "next/server";
import { PageHeader, StatCard, StatusBadge, money } from "@/components/ui";

export const instant = false;


async function DashboardContent() {
  await connection();
  const supabase = await createSupabaseServer();
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const [{ data: variants }, { data: inventory }, { data: products }, { data: sales }, { data: deliveries }, { data: warehouses }] = await Promise.all([
    supabase.from("product_variants").select("*"),
    supabase.from("inventory").select("*"),
    supabase.from("products").select("*"),
    supabase.from("sales").select("*").order("created_at", { ascending: false }).limit(200),
    supabase.from("delivery_notes").select("*"),
    supabase.from("warehouses").select("*"),
  ]);

  const variantById = new Map((variants ?? []).map((v: { id: string }) => [v.id, v]));
  const productById = new Map((products ?? []).map((p: { id: string }) => [p.id, p]));

  const stockByVariant = new Map<string, number>();
  (inventory ?? []).forEach((row: { variant_id: string; quantity: number }) => {
    stockByVariant.set(row.variant_id, (stockByVariant.get(row.variant_id) ?? 0) + row.quantity);
  });

  const inventoryValue = (inventory ?? []).reduce((sum: number, row: { variant_id: string; quantity: number }) => {
    const v = variantById.get(row.variant_id) as { sale_price?: number } | undefined;
    return sum + row.quantity * Number(v?.sale_price ?? 0);
  }, 0);

  type VariantRow = { id: string; product_id: string; variant_name: string | null; sku_variant: string };
  const critical = ((variants ?? []) as VariantRow[])
    .map((v) => ({ v, stock: stockByVariant.get(v.id) ?? 0 }))
    .filter((x) => x.stock <= 5)
    .sort((a, b) => a.stock - b.stock)
    .slice(0, 6);

  const todaySales = (sales ?? []).filter((s: { created_at: string }) => new Date(s.created_at) >= today);
  const todayTotal = todaySales.reduce((sum: number, s: { grand_total: number }) => sum + Number(s.grand_total), 0);
  const pendingDeliveries = (deliveries ?? []).filter((d: { status: string }) => d.status === "PREPARANDO" || d.status === "EN_TRANSITO").length;

  const quick = [
    { href: "/inventario", icon: "▦", title: "Agregar producto", desc: "Con foto, precio y stock" },
    { href: "/ventas", icon: "🧾", title: "Nueva venta", desc: "Nota de venta en segundos" },
    { href: "/almacenes", icon: "⬢", title: "Traspasar stock", desc: "Entre almacenes" },
    { href: "/reportes", icon: "📊", title: "Ver reportes", desc: "Ganancias y rotación" },
  ];

  return (
    <main className="p-6 md:p-8">
      <PageHeader title="¡Hola! 👋 Esto es tu negocio hoy" description="Así va tu negocio hoy: cuánto vendiste, qué falta por entregar y qué productos debes reponer.">
        <Link href="/ventas" className="rounded-2xl bg-green-600 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-green-600/25 transition hover:bg-green-700">+ Nueva venta</Link>
      </PageHeader>

      <section className="overflow-hidden rounded-[28px] bg-gradient-to-r from-emerald-700 via-green-600 to-emerald-500 p-7 text-white shadow-lg shadow-green-600/20 md:p-8">
        <p className="text-sm font-medium text-green-100">Ventas de hoy</p>
        <p className="mt-1 text-4xl font-black md:text-5xl">{money(todayTotal)}</p>
        <p className="mt-2 text-sm text-green-100">{todaySales.length} venta(s) hoy · {sales?.length ?? 0} en total · {warehouses?.length ?? 0} almacén(es)</p>
        <div className="mt-6 flex flex-wrap gap-2">
          {quick.map((q) => (
            <Link key={q.href} href={q.href} className="rounded-2xl bg-white/15 px-4 py-2.5 text-sm font-semibold backdrop-blur transition hover:bg-white/25">
              {q.icon} {q.title}
            </Link>
          ))}
        </div>
      </section>

      <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Valor del inventario" value={money(inventoryValue)} hint="Al precio de venta, en todos los almacenes" tone="green" />
        <StatCard label="Productos (variantes)" value={String(variants?.length ?? 0)} hint={`${products?.length ?? 0} productos base`} />
        <StatCard label="Agotados" value={String((variants ?? []).filter((v: { id: string }) => (stockByVariant.get(v.id) ?? 0) === 0).length)} hint="Sin stock en ningún almacén" tone="red" />
        <StatCard label="Entregas pendientes" value={String(pendingDeliveries)} hint="En preparación o en tránsito" tone="amber" />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className="rounded-3xl border border-slate-100 bg-white p-6 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-bold text-slate-900">⚠ Productos críticos</h2>
            <Link href="/inventario" className="text-sm font-semibold text-green-700">Ver inventario →</Link>
          </div>
          {critical.length === 0 ? (
            <p className="rounded-2xl bg-green-50 p-5 text-sm text-green-800">🎉 Sin productos críticos. Todo el stock está por encima del mínimo… o aún no cargaste productos.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {critical.map(({ v, stock }) => (
                <li key={v.id} className="flex items-center justify-between py-3">
                  <div>
                    <p className="font-semibold text-slate-800">{(productById.get(v.product_id) as { name?: string } | undefined)?.name ?? "Producto"} <span className="font-normal text-slate-400">{v.variant_name ?? ""}</span></p>
                    <p className="text-xs text-slate-400">SKU {v.sku_variant}</p>
                  </div>
                  <span className={`rounded-full px-3 py-1 text-xs font-bold ${stock === 0 ? "bg-red-100 text-red-600" : "bg-amber-100 text-amber-700"}`}>{stock === 0 ? "Agotado" : `${stock} uds`}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-3xl border border-slate-100 bg-white p-6 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-bold text-slate-900">🧾 Últimas ventas</h2>
            <Link href="/ventas" className="text-sm font-semibold text-green-700">Todas las ventas →</Link>
          </div>
          {!sales || sales.length === 0 ? (
            <p className="rounded-2xl bg-slate-50 p-5 text-sm text-slate-500">Todavía no hay ventas. Crea la primera desde <Link href="/ventas" className="font-bold text-green-700">Ventas</Link>.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {sales.slice(0, 6).map((s: { id: string; invoice_number: number; grand_total: number; status: string; created_at: string }) => (
                <li key={s.id} className="flex items-center justify-between py-3">
                  <div>
                    <p className="font-semibold text-slate-800">Venta #{s.invoice_number}</p>
                    <p className="text-xs text-slate-400">{new Date(s.created_at).toLocaleString("es")}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-bold text-slate-900">{money(s.grand_total)}</span>
                    <StatusBadge text={s.status} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}

export default function DashboardPage() {
  return (
    <AuthGuard>
      <DashboardContent />
    </AuthGuard>
  );
}
