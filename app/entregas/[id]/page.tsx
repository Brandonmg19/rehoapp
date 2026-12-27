import Link from "next/link";
import { createSupabaseServer } from "@/lib/supabase-server";
import PrintButton from "@/components/PrintButton";
import { connection } from "next/server";
import { StatusBadge } from "@/components/ui";

export const instant = false;

export default async function NotaEntregaPage({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const supabase = await createSupabaseServer();
  const { id } = await params;
  const { data: delivery } = await supabase.from("delivery_notes").select("*").eq("id", id).single();
  if (!delivery) {
    return (
      <main className="p-8">
        <p className="text-slate-600">No se encontró esta nota de entrega.</p>
        <Link href="/entregas" className="font-bold text-green-700">← Volver a Entregas</Link>
      </main>
    );
  }

  const [{ data: sale }, { data: items }] = await Promise.all([
    supabase.from("sales").select("*").eq("id", delivery.sale_id).single(),
    supabase.from("sale_items").select("*, product_variants(variant_name, product_id)").eq("sale_id", delivery.sale_id),
  ]);
  const { data: customer } = sale?.customer_id
    ? await supabase.from("customers").select("*").eq("id", sale.customer_id).single()
    : { data: null };
  const productIds = [...new Set((items ?? []).map((i: { product_variants?: { product_id?: string } | null }) => i.product_variants?.product_id).filter(Boolean))] as string[];
  const { data: products } = productIds.length ? await supabase.from("products").select("id, name").in("id", productIds) : { data: [] };
  const productName = new Map<string, string>((products ?? []).map((p: { id: string; name: string }) => [p.id, p.name]));

  return (
    <main className="p-6 md:p-8">
      <div className="mb-5 flex flex-wrap items-center gap-3 print:hidden">
        <Link href="/entregas" className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700">← Entregas</Link>
        <PrintButton label="🖨 Imprimir / PDF · Nota de entrega" />
      </div>

      <article id="print-area" className="mx-auto max-w-3xl rounded-[28px] border border-slate-200 bg-white p-8 shadow-sm md:p-10">
        <div className="mb-2 h-2 rounded-full bg-gradient-to-r from-green-600 to-emerald-400" />
        <header className="flex items-start justify-between border-b border-slate-100 pb-6 pt-3">
          <div>
            <p className="text-2xl font-black text-slate-900">reho<span className="text-green-600">app</span></p>
            <p className="mt-1 text-sm text-slate-500">Documento de despacho · Sin precios</p>
          </div>
          <div className="text-right">
            <p className="text-xl font-black uppercase tracking-wide text-slate-900">Nota de entrega</p>
            <p className="text-sm text-slate-500">Venta #{sale?.invoice_number ?? "—"}<br />{new Date(delivery.created_at).toLocaleString("es")}</p>
          </div>
        </header>

        <section className="grid gap-4 py-6 sm:grid-cols-2">
          <div className="rounded-2xl bg-slate-50 p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Entregar a</p>
            <p className="mt-1 font-bold text-slate-900">{customer?.full_name ?? "Cliente"}</p>
            <p className="text-sm text-slate-500">{customer?.address ?? "—"}<br />{customer?.phone ?? ""}</p>
          </div>
          <div className="rounded-2xl bg-slate-50 p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Envío</p>
            <p className="mt-1 font-bold text-slate-900">{delivery.carrier ?? "Por asignar"}</p>
            <p className="text-sm text-slate-500">Guía: {delivery.tracking_number ?? "—"}</p>
            <p className="mt-2"><StatusBadge text={delivery.status} /></p>
          </div>
        </section>

        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-400">
              <th className="py-2 pr-2">Descripción</th><th className="py-2 text-right">Cantidad</th><th className="py-2 text-right">Recibido ✓</th>
            </tr>
          </thead>
          <tbody>
            {(items ?? []).map((item: { id: string; quantity: number; product_variants?: { variant_name?: string | null; product_id?: string } | null }) => (
              <tr key={item.id} className="border-b border-slate-100">
                <td className="py-3 pr-2 font-medium text-slate-800">{productName.get(item.product_variants?.product_id ?? "") ?? "Producto"} <span className="text-slate-400">{item.product_variants?.variant_name ?? ""}</span></td>
                <td className="py-3 text-right">{item.quantity}</td>
                <td className="py-3 text-right text-slate-300">☐</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="mt-8 grid gap-6 sm:grid-cols-2">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Firma de recibido</p>
            {delivery.signature_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={delivery.signature_url} alt="Firma del cliente" className="mt-2 h-24 rounded-xl border border-slate-200 bg-white object-contain p-2" />
            ) : (
              <div className="mt-2 h-24 rounded-xl border border-slate-200" />
            )}
            <p className="mt-2 text-sm text-slate-600">Recibido por: <b>________________________</b></p>
            {delivery.photo_evidence_url && <p className="mt-1 break-all text-xs text-slate-400">Evidencia: {delivery.photo_evidence_url}</p>}
          </div>
          <div className="rounded-2xl bg-slate-50 p-4 text-sm text-slate-500">
            <p className="font-bold text-slate-800">Por favor verifique:</p>
            <ul className="mt-1 list-disc pl-5">
              <li>Cantidades contra esta lista</li>
              <li>Estado del paquete</li>
              <li>Firme solo si todo está conforme</li>
            </ul>
          </div>
        </div>

        <footer className="mt-10 border-t border-slate-100 pt-5 text-center text-sm text-slate-400">
          Entrega correspondiente a la venta #{sale?.invoice_number ?? "—"} · rehoapp
        </footer>
      </article>
    </main>
  );
}
