"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/components/AuthGuard";
import { PageHeader, StatCard, StatusBadge, money } from "@/components/ui";

type Notif = { id: string; icon: string; title: string; detail: string; href: string; tone: "red" | "amber" | "blue" | "green"; action: string };

export default function NotificacionesManager() {
  const { role } = useAuth();
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<Notif[]>([]);
  const [todayTotal, setTodayTotal] = useState(0);
  const [todayCount, setTodayCount] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    const [inv, vars, prods, sales, dels, invits] = await Promise.all([
      supabase.from("inventory").select("*"),
      supabase.from("product_variants").select("*"),
      supabase.from("products").select("*"),
      supabase.from("sales").select("*").order("created_at", { ascending: false }),
      supabase.from("delivery_notes").select("*"),
      supabase.from("invitations").select("*"),
    ]);
    const variantById = new Map<string, { product_id: string; variant_name: string | null }>((vars.data ?? []).map((v: { id: string; product_id: string; variant_name: string | null }) => [v.id, v]));
    const productById = new Map<string, string>((prods.data ?? []).map((p: { id: string; name: string }) => [p.id, p.name]));
    const stockByVariant = new Map<string, number>();
    (inv.data ?? []).forEach((r: { variant_id: string; quantity: number }) => stockByVariant.set(r.variant_id, (stockByVariant.get(r.variant_id) ?? 0) + r.quantity));
    const minByVariant = new Map<string, number>();
    (inv.data ?? []).forEach((r: { variant_id: string; min_stock: number }) => minByVariant.set(r.variant_id, (minByVariant.get(r.variant_id) ?? 0) + r.min_stock));

    const list: Notif[] = [];
    (vars.data ?? []).forEach((v: { id: string; product_id: string; variant_name: string | null; sku_variant: string }) => {
      const stock = stockByVariant.get(v.id) ?? 0;
      const min = minByVariant.get(v.id) || 5;
      const name = `${productById.get(v.product_id) ?? "Producto"} ${v.variant_name ?? ""}`.trim();
      if (stock === 0) list.push({ id: `agotado-${v.id}`, icon: "🚫", title: `${name} está AGOTADO`, detail: `Código ${v.sku_variant}. Repón stock o haz un traspaso.`, href: "/inventario", tone: "red", action: "Ver inventario" });
      else if (stock <= min) list.push({ id: `bajo-${v.id}`, icon: "⚠️", title: `${name} está por acabarse`, detail: `Quedan ${stock} uds (mínimo ${min}). Código ${v.sku_variant}.`, href: "/inventario", tone: "amber", action: "Revisar stock" });
    });

    (sales.data ?? []).filter((s: { status: string }) => s.status === "PENDIENTE").forEach((s: { id: string; invoice_number: number; grand_total: number }) => {
      list.push({ id: `pago-${s.id}`, icon: "💰", title: `Pago pendiente · Venta #${s.invoice_number}`, detail: `Te deben ${money(s.grand_total)}. Recuérdale al cliente por WhatsApp desde Pedidos.`, href: "/pedidos", tone: "amber", action: "Ver pedidos" });
    });

    const deliveryIds = new Set<string>();
    (dels.data ?? []).forEach((d: { id: string; sale_id: string; status: string }) => {
      if (d.status === "PREPARANDO") list.push({ id: `prep-${d.id}`, icon: "📦", title: "Entrega por preparar", detail: "Hay una venta esperando despacho en Entregas.", href: "/entregas", tone: "blue", action: "Preparar entrega" });
      if (d.status === "EN_TRANSITO") list.push({ id: `trans-${d.id}`, icon: "🚚", title: "Entrega en camino", detail: "Un pedido va en tránsito. Confirma la recepción con la firma.", href: "/entregas", tone: "blue", action: "Ver entregas" });
      deliveryIds.add(d.sale_id);
    });

    if (role === "ADMIN") {
      (invits.data ?? []).filter((i: { is_used: boolean; expires_at: string }) => !i.is_used && new Date(i.expires_at) < new Date()).forEach((i: { id: string; email: string }) => {
        list.push({ id: `inv-${i.id}`, icon: "✉️", title: `Invitación vencida: ${i.email}`, detail: "Genera una nueva desde Equipo si esa persona aún necesita entrar.", href: "/equipo", tone: "amber", action: "Ir a Equipo" });
      });
    }

    const today = new Date(); today.setHours(0, 0, 0, 0);
    const todays = (sales.data ?? []).filter((s: { created_at: string }) => new Date(s.created_at) >= today);
    setTodayCount(todays.length);
    setTodayTotal(todays.reduce((sum: number, s: { grand_total: number }) => sum + Number(s.grand_total), 0));
    setItems(list);
    setLoading(false);
  }, [role]);

  useEffect(() => { load(); }, [load]);

  const alerts = useMemo(() => items.filter((i) => i.tone === "red" || i.tone === "amber").length, [items]);

  return (
    <main className="p-6 md:p-8">
      <PageHeader title="🔔 Notificaciones" description="Lo que necesita tu atención hoy: productos que se acaban, pagos por cobrar y entregas por hacer. Toca cada aviso para ir directo al módulo.">
        <button onClick={load} className="btn3d rounded-2xl bg-slate-900 px-5 py-3 text-sm font-bold text-white">↻ Actualizar avisos</button>
      </PageHeader>

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Avisos urgentes" value={String(alerts)} tone={alerts ? "amber" : "green"} hint="Stock bajo/agotado y pagos pendientes" />
        <StatCard label="Entregas en curso" value={String(items.filter((i) => i.id.startsWith("prep-") || i.id.startsWith("trans-")).length)} tone="blue" />
        <StatCard label="Ventas de hoy" value={String(todayCount)} hint={money(todayTotal)} tone="green" />
        <StatCard label="Total de avisos" value={String(items.length)} />
      </div>

      {loading ? <p className="text-slate-500">Revisando tu negocio…</p> : items.length === 0 ? (
        <div className="rounded-[28px] border border-green-100 bg-green-50 p-10 text-center">
          <p className="text-5xl">🎉</p>
          <h2 className="mt-3 text-xl font-extrabold text-slate-900">¡Todo en orden!</h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-slate-600">No tienes productos por acabarse, pagos pendientes ni entregas esperando. Sigue vendiendo.</p>
        </div>
      ) : (
        <ul className="space-y-3">
          {items.map((n) => (
            <li key={n.id} className="flex flex-wrap items-center gap-4 rounded-3xl border border-slate-100 bg-white p-5 shadow-sm">
              <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-2xl ${n.tone === "red" ? "bg-red-50" : n.tone === "amber" ? "bg-amber-50" : "bg-blue-50"}`}>{n.icon}</span>
              <div className="min-w-[220px] flex-1">
                <p className="font-bold text-slate-900">{n.title}</p>
                <p className="text-sm text-slate-500">{n.detail}</p>
              </div>
              <Link href={n.href} className="btn3d rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-bold text-white">{n.action} →</Link>
            </li>
          ))}
        </ul>
      )}

      <p className="mt-6 flex items-center gap-2 text-sm text-slate-400">
        <StatusBadge text="PAGADA" /> También te avisamos aquí cuando haya ventas nuevas, entregas listas y productos críticos.
      </p>
    </main>
  );
}
