import Link from "next/link";
import { createSupabaseServer } from "@/lib/supabase-server";
import PrintButton from "@/components/PrintButton";
import { connection } from "next/server";
import { money } from "@/components/ui";

export const instant = false;

export default async function NotaVentaPage({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const supabase = await createSupabaseServer();
  const { id } = await params;
  const [{ data: sale }, { data: items }, { data: customer }, { data: warehouse }] = await Promise.all([
    supabase.from("sales").select("*").eq("id", id).single(),
    supabase.from("sale_items").select("*, product_variants(name:sku_variant, variant_name, product_id)").eq("sale_id", id),
    supabase.from("customers").select("*").eq("id", (await supabase.from("sales").select("customer_id").eq("id", id).single()).data?.customer_id ?? "").single(),
    supabase.from("warehouses").select("name").eq("id", (await supabase.from("sales").select("warehouse_id").eq("id", id).single()).data?.warehouse_id ?? "").single(),
  ]);

  if (!sale) {
    return (
      <main className="p-8">
        <p className="text-slate-600">No se encontró esta nota de venta.</p>
        <Link href="/ventas" className="font-bold text-green-700">← Volver a Ventas</Link>
      </main>
    );
  }

  const productIds = [...new Set((items ?? []).map((i: { product_variants?: { product_id?: string } | null }) => i.product_variants?.product_id).filter(Boolean))] as string[];
  const { data: products } = productIds.length
    ? await supabase.from("products").select("id, name").in("id", productIds)
    : { data: [] as { id: string; name: string }[] };
  const productName = new Map<string, string>((products ?? []).map((p: { id: string; name: string }) => [p.id, p.name]));

  const paid = sale.status === "PAGADA";

  return (
    <main className="p-6 md:p-8">
      <div className="mb-5 flex flex-wrap items-center gap-3 print:hidden">
        <Link href="/ventas" className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700">← Ventas</Link>
        <PrintButton label="🖨 Imprimir / PDF · Nota de venta" />
        <Link href={`/entregas`} className="rounded-xl bg-green-600 px-4 py-2.5 text-sm font-semibold text-white">Ir a Entregas →</Link>
      </div>

      <article id="print-area" className="relative mx-auto max-w-3xl overflow-hidden rounded-[28px] border border-slate-200 bg-white p-8 shadow-sm md:p-10">
        <div className="absolute inset-x-0 top-0 h-2 bg-gradient-to-r from-green-600 to-emerald-400" />
        {paid && (
          <span className="absolute right-8 top-20 rotate-[-12deg] rounded-xl border-4 border-green-600 px-4 py-1 text-xl font-black uppercase tracking-widest text-green-600 opacity-80">Pagada</span>
        )}
        <header className="flex items-start justify-between border-b border-slate-100 pb-6">
          <div>
            <p className="text-2xl font-black text-slate-900">reho<span className="text-green-600">app</span></p>
            <p className="mt-1 text-sm text-slate-500">{warehouse?.name ?? "Mi negocio"}<br />Gracias por su compra</p>
          </div>
          <div className="text-right">
            <p className="text-xl font-black uppercase tracking-wide text-green-700">Nota de venta</p>
            <p className="text-sm text-slate-500">Nº #{sale.invoice_number}<br />{new Date(sale.created_at).toLocaleString("es")}</p>
          </div>
        </header>

        <section className="grid gap-4 py-6 sm:grid-cols-2">
          <div className="rounded-2xl bg-slate-50 p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Facturar a</p>
            <p className="mt-1 font-bold text-slate-900">{customer?.full_name ?? "Cliente"}</p>
            <p className="text-sm text-slate-500">{customer?.phone ?? ""}<br />{customer?.address ?? ""}</p>
          </div>
          <div className="rounded-2xl bg-slate-50 p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Pago</p>
            <p className="mt-1 font-bold text-slate-900">{sale.payment_method ?? "—"}</p>
            <p className="text-sm text-slate-500">Estado: {sale.status}</p>
          </div>
        </section>

        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-400">
              <th className="py-2 pr-2">Producto</th><th className="py-2 text-right">Cant.</th><th className="py-2 text-right">Precio</th><th className="py-2 text-right">Total</th>
            </tr>
          </thead>
          <tbody>
            {(items ?? []).map((item: { id: string; quantity: number; price_at_sale: number; product_variants?: { variant_name?: string | null; product_id?: string } | null }) => (
              <tr key={item.id} className="border-b border-slate-100">
                <td className="py-3 pr-2 font-medium text-slate-800">
                  {productName.get(item.product_variants?.product_id ?? "") ?? "Producto"} <span className="text-slate-400">{item.product_variants?.variant_name ?? ""}</span>
                </td>
                <td className="py-3 text-right">{item.quantity}</td>
                <td className="py-3 text-right">{money(item.price_at_sale)}</td>
                <td className="py-3 text-right font-semibold">{money(item.quantity * Number(item.price_at_sale))}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="ml-auto mt-6 w-full max-w-xs space-y-1.5 text-sm">
          <div className="flex justify-between"><span className="text-slate-500">Subtotal</span><span>{money(sale.subtotal)}</span></div>
          {(Number(sale.subtotal) + Number(sale.tax_total) - Number(sale.grand_total)) > 0.005 && <div className="flex justify-between text-red-600"><span>Descuento</span><span>−{money(Number(sale.subtotal) + Number(sale.tax_total) - Number(sale.grand_total))}</span></div>}
          <div className="flex justify-between"><span className="text-slate-500">Impuesto</span><span>{money(sale.tax_total)}</span></div>
          <div className="flex justify-between rounded-xl bg-green-50 px-3 py-2 text-base font-extrabold text-green-800"><span>Total</span><span>{money(sale.grand_total)}</span></div>
        </div>

        <footer className="mt-10 border-t border-slate-100 pt-5 text-center text-sm text-slate-400">
          ¡Gracias por su compra! · Conserve este documento como comprobante.
        </footer>
      </article>
    </main>
  );
}
