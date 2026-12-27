"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { waLink, waMessages } from "@/lib/whatsapp";
import SignaturePad from "@/components/SignaturePad";
import { PageHeader, StatCard, StatusBadge, cardCls, inputCls, labelCls, btnPrimary, money } from "@/components/ui";

type Delivery = { id: string; sale_id: string; status: string; tracking_number: string | null; carrier: string | null; photo_evidence_url: string | null; signature_url: string | null; delivered_at: string | null; created_at: string };
type Sale = { id: string; invoice_number: number; grand_total: number; customer_id: string | null; status: string };
type Customer = { id: string; full_name: string; phone: string | null };

const STATUSES = ["PREPARANDO", "EN_TRANSITO", "ENTREGADO", "FALLIDO"];

export default function EntregasManager() {
  const [deliveries, setDeliveries] = useState<Delivery[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [form, setForm] = useState({ status: "PREPARANDO", carrier: "", tracking_number: "", photo_evidence_url: "" });
  const [signature, setSignature] = useState<string | null>(null);
  const [saleForDelivery, setSaleForDelivery] = useState("");
  const [filter, setFilter] = useState("todos");

  const load = useCallback(async () => {
    setLoading(true);
    const [d, s, c] = await Promise.all([
      supabase.from("delivery_notes").select("*").order("created_at", { ascending: false }),
      supabase.from("sales").select("*").order("created_at", { ascending: false }),
      supabase.from("customers").select("*"),
    ]);
    const firstError = [d, s, c].find((r) => r.error)?.error;
    setError(firstError ? firstError.message : "");
    setDeliveries((d.data ?? []) as Delivery[]);
    setSales((s.data ?? []) as Sale[]);
    setCustomers((c.data ?? []) as Customer[]);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const saleById = useMemo(() => new Map(sales.map((s) => [s.id, s])), [sales]);
  const customerName = (saleId: string) => {
    const sale = saleById.get(saleId);
    return customers.find((c) => c.id === sale?.customer_id)?.full_name ?? "Cliente";
  };
  const salesWithoutDelivery = sales.filter((s) => !deliveries.some((d) => d.sale_id === s.id));
  const filtered = deliveries.filter((d) => filter === "todos" || d.status === filter);

  function selectDelivery(d: Delivery) {
    setSelectedId(d.id); setSignature(null);
    setForm({ status: d.status, carrier: d.carrier ?? "", tracking_number: d.tracking_number ?? "", photo_evidence_url: d.photo_evidence_url ?? "" });
  }

  async function createDelivery(e: React.FormEvent) {
    e.preventDefault(); setError(""); setOk("");
    if (!saleForDelivery) { setError("Elige una venta."); return; }
    const { error } = await supabase.from("delivery_notes").insert({ sale_id: saleForDelivery, status: "PREPARANDO" });
    if (error) { setError(error.message); return; }
    setOk("Nota de entrega creada."); setSaleForDelivery(""); await load();
  }

  async function saveDelivery(e: React.FormEvent) {
    e.preventDefault(); setError(""); setOk("");
    if (!selectedId) return;
    let signatureUrl: string | null = null;
    if (signature) {
      try {
        const blob = await (await fetch(signature)).blob();
        const path = `${selectedId}-${Date.now()}.png`;
        const { error: ue } = await supabase.storage.from("firmas").upload(path, blob, { contentType: "image/png", upsert: true });
        if (ue) throw new Error(ue.message);
        signatureUrl = supabase.storage.from("firmas").getPublicUrl(path).data.publicUrl;
      } catch (err) {
        setError(`No se pudo guardar la firma en la nube (${err instanceof Error ? err.message : "error"}). Crea el bucket público "firmas" en Supabase → Storage. El resto de los datos sí se guardará si vuelves a intentarlo sin firma nueva.`);
        return;
      }
    }
    const payload: Record<string, unknown> = {
      status: form.status, carrier: form.carrier || null, tracking_number: form.tracking_number || null, photo_evidence_url: form.photo_evidence_url || null,
    };
    if (signatureUrl) payload.signature_url = signatureUrl;
    if (form.status === "ENTREGADO") payload.delivered_at = new Date().toISOString();
    const { error } = await supabase.from("delivery_notes").update(payload).eq("id", selectedId);
    if (error) { setError(error.message); return; }
    setOk("Entrega actualizada."); setSignature(null); await load();
  }

  return (
    <main className="p-6 md:p-8">
      <PageHeader title="Entregas y envíos" description="Del almacén a la puerta del cliente: preparación, transporte, seguimiento y firma de recibido." />

      {error && <div className="mb-5 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">{error}</div>}
      {ok && <div className="mb-5 rounded-2xl border border-green-200 bg-green-50 px-4 py-3 text-sm font-medium text-green-700">{ok}</div>}

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="En preparación" value={String(deliveries.filter((d) => d.status === "PREPARANDO").length)} tone="amber" />
        <StatCard label="En tránsito" value={String(deliveries.filter((d) => d.status === "EN_TRANSITO").length)} tone="blue" />
        <StatCard label="Entregadas" value={String(deliveries.filter((d) => d.status === "ENTREGADO").length)} tone="green" />
        <StatCard label="Total entregas" value={String(deliveries.length)} />
      </div>

      <div className="grid gap-6 xl:grid-cols-[1fr_420px]">
        <section className="space-y-3">
          <div className="flex flex-wrap gap-2">
            {["todos", ...STATUSES].map((s) => (
              <button key={s} onClick={() => setFilter(s)} className={`rounded-full px-4 py-2 text-sm font-semibold ${filter === s ? "bg-slate-900 text-white" : "bg-white text-slate-600 shadow-sm"}`}>{s === "todos" ? "Todas" : s.replace("_", " ")}</button>
            ))}
          </div>
          {loading ? <p className="text-slate-500">Cargando entregas…</p> : filtered.length === 0 ? (
            <p className="rounded-3xl bg-white p-6 text-slate-500 shadow-sm">Sin entregas en este filtro. Al registrar una venta se crea su nota de entrega automáticamente.</p>
          ) : filtered.map((d) => {
            const sale = saleById.get(d.sale_id);
            return (
              <article key={d.id} className={`rounded-3xl border bg-white p-5 shadow-sm ${selectedId === d.id ? "border-green-400 ring-2 ring-green-100" : "border-slate-100"}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-bold text-slate-900">Entrega · Venta #{sale?.invoice_number ?? "—"} — {customerName(d.sale_id)}</p>
                  <StatusBadge text={d.status} />
                </div>
                <p className="mt-1 text-sm text-slate-500">
                  {sale ? `${money(sale.grand_total)} · ` : ""}{d.carrier ?? "Sin transportista"}{d.tracking_number ? ` · Guía ${d.tracking_number}` : ""}
                  {d.signature_url ? " · Firmado ✓" : ""}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button onClick={() => selectDelivery(d)} className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white">Actualizar / Firma</button>
                  <Link href={`/entregas/${d.id}`} className="rounded-xl bg-green-600 px-4 py-2 text-sm font-semibold text-white">Nota de entrega 🖨</Link>
                  {sale && <Link href={`/ventas/${sale.id}`} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700">Ver venta</Link>}
                  {sale && (() => {
                    const phone = customers.find((c) => c.id === sale.customer_id)?.phone;
                    const link = waLink(phone, waMessages.entrega(sale.invoice_number, d.status, d.tracking_number));
                    return link ? <a href={link} target="_blank" rel="noreferrer" className="rounded-xl bg-[#25D366] px-4 py-2 text-sm font-bold text-white">💬 WhatsApp</a> : null;
                  })()}
                </div>
              </article>
            );
          })}
        </section>

        <div className="space-y-6">
          <form onSubmit={saveDelivery} className={cardCls}>
            <h2 className="text-lg font-bold">Actualizar entrega</h2>
            {!selectedId ? <p className="mt-2 text-sm text-slate-500">Selecciona una entrega de la lista para editar su estado, guía y firma.</p> : (
              <>
                <div className="mt-4 space-y-3">
                  <div><label className={labelCls}>Estado</label>
                    <select className={inputCls} value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>{STATUSES.map((s) => <option key={s} value={s}>{s.replace("_", " ")}</option>)}</select></div>
                  <div className="grid grid-cols-2 gap-3">
                    <div><label className={labelCls}>Transportista</label><input className={inputCls} value={form.carrier} onChange={(e) => setForm({ ...form, carrier: e.target.value })} placeholder="DHL, FedEx…" /></div>
                    <div><label className={labelCls}>Nº de guía</label><input className={inputCls} value={form.tracking_number} onChange={(e) => setForm({ ...form, tracking_number: e.target.value })} /></div>
                  </div>
                  <div><label className={labelCls}>Foto de evidencia (URL, opcional)</label><input className={inputCls} value={form.photo_evidence_url} onChange={(e) => setForm({ ...form, photo_evidence_url: e.target.value })} placeholder="https://… foto del paquete entregado" /></div>
                  <div><label className={labelCls}>Firma del cliente</label><SignaturePad onChange={setSignature} /></div>
                </div>
                <button className={`${btnPrimary} mt-5 w-full`}>Guardar entrega</button>
              </>
            )}
          </form>

          <form onSubmit={createDelivery} className={cardCls}>
            <h2 className="font-bold">Nueva nota de entrega</h2>
            <p className="mt-1 text-sm text-slate-500">Para ventas que aún no tienen entrega.</p>
            <div className="mt-3">
              <label className={labelCls}>Venta</label>
              <select className={inputCls} value={saleForDelivery} onChange={(e) => setSaleForDelivery(e.target.value)}>
                <option value="">Elige una venta…</option>
                {salesWithoutDelivery.map((s) => <option key={s.id} value={s.id}>#{s.invoice_number} — {customerName(s.id)} — {money(s.grand_total)}</option>)}
              </select>
            </div>
            <button className="mt-4 w-full rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white">Crear nota de entrega</button>
          </form>
        </div>
      </div>
    </main>
  );
}
