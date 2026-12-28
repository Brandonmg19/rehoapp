"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useSessionRole, type Role } from "@/components/AuthGuard";
import { supabase } from "@/lib/supabase";
import ThemeToggle from "@/components/ThemeToggle";

type NavLink = { href: string; label: string; desc: string; icon: string; roles: Role[] };
const ALL: Role[] = ["ADMIN", "MANAGER", "ALMACENISTA", "VENDEDOR"];

const groups: { title: string; links: NavLink[] }[] = [
  {
    title: "Operación",
    links: [
      { href: "/", label: "Panel", desc: "Resumen del negocio", icon: "⌂", roles: ALL },
      { href: "/inventario", label: "Inventario", desc: "Productos y stock", icon: "▦", roles: ["ADMIN", "MANAGER", "ALMACENISTA"] },
      { href: "/almacenes", label: "Almacenes", desc: "Bodegas y traspasos", icon: "⬢", roles: ["ADMIN", "MANAGER", "ALMACENISTA"] },
      { href: "/pedidos", label: "Pedidos", desc: "Órdenes y estados", icon: "🛒", roles: ["ADMIN", "MANAGER", "VENDEDOR"] },
      { href: "/notificaciones", label: "Notificaciones", desc: "Avisos importantes", icon: "🔔", roles: ALL },
    ],
  },
  {
    title: "Comercial",
    links: [
      { href: "/ventas", label: "Ventas", desc: "Notas de venta", icon: "🧾", roles: ["ADMIN", "MANAGER", "VENDEDOR"] },
      { href: "/entregas", label: "Entregas y envíos", desc: "Despacho y firma", icon: "🚚", roles: ["ADMIN", "MANAGER", "ALMACENISTA"] },
    ],
  },
  {
    title: "Gestión",
    links: [
      { href: "/reportes", label: "Reportes", desc: "Ventas y ganancias", icon: "📊", roles: ["ADMIN", "MANAGER"] },
      { href: "/equipo", label: "Equipo", desc: "Roles y permisos", icon: "👥", roles: ["ADMIN"] },
      { href: "/bitacora", label: "Bitácora", desc: "Errores y auditoría", icon: "🧭", roles: ["ADMIN"] },
      { href: "/admin", label: "Administración", desc: "BD y nube", icon: "☁", roles: ["ADMIN"] },
    ],
  },
];

export default function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { role, email, permissions } = useSessionRole();
  const [notifCount, setNotifCount] = useState(0);

  useEffect(() => {
    if (!role) { setNotifCount(0); return; }
    let cancelled = false;
    (async () => {
      const [inv, salesPending, deliveriesPending] = await Promise.all([
        supabase.from("inventory").select("quantity, min_stock"),
        supabase.from("sales").select("*", { count: "exact", head: true }).eq("status", "PENDIENTE"),
        supabase.from("delivery_notes").select("*", { count: "exact", head: true }).in("status", ["PREPARANDO", "EN_TRANSITO"]),
      ]);
      if (cancelled) return;
      const low = (inv.data ?? []).filter((r: { quantity: number; min_stock: number }) => r.quantity <= r.min_stock).length;
      setNotifCount(low + (salesPending.count ?? 0) + (deliveriesPending.count ?? 0));
    })();
    return () => { cancelled = true; };
  }, [role, pathname]);
  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));
  const visibleGroups = groups
    .map((g) => ({
      ...g,
      links: g.links.filter((l) => {
        if (!role || !l.roles.includes(role)) return false;
        const key = l.href.split("/").filter(Boolean)[0] ?? "panel";
        if (key !== "panel" && permissions?.modules && permissions.modules[key] === false) return false;
        return true;
      }),
    }))
    .filter((g) => g.links.length > 0);

  async function logout() {
    await supabase.auth.signOut();
    router.replace("/login");
    router.refresh();
  }

  return (
    <aside className="app-sidebar flex w-full shrink-0 flex-col text-white shadow-2xl md:sticky md:top-0 md:h-screen md:w-[280px]">
      <div className="flex items-center gap-3 px-6 py-6">
        <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-green-500 text-xl font-black shadow-lg shadow-green-500/30">r</div>
        <div>
          <p className="text-xl font-extrabold leading-none">reho<span className="text-green-400">app</span></p>
          <p className="mt-1 text-[11px] font-medium uppercase tracking-widest text-slate-400">Inventario inteligente</p>
        </div>
        {email ? (
          <button onClick={logout} className="ml-auto rounded-xl bg-white/10 px-3 py-2 text-xs font-bold md:hidden">Salir</button>
        ) : (
          <Link href="/login" className="ml-auto rounded-xl bg-green-500 px-3 py-2 text-xs font-bold md:hidden">Entrar</Link>
        )}
      </div>

      <nav className="flex gap-4 overflow-x-auto px-3 pb-4 md:flex-1 md:flex-col md:gap-5 md:overflow-y-auto md:px-4">
        {visibleGroups.map((group) => (
          <div key={group.title} className="shrink-0">
            <p className="hidden px-3 pb-2 text-[10px] font-bold uppercase tracking-[0.2em] text-slate-500 md:block">{group.title}</p>
            <div className="flex gap-1 md:flex-col">
              {group.links.map((link) => {
                const active = isActive(link.href);
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    className={`group flex items-center gap-3 whitespace-nowrap rounded-2xl px-3.5 py-2.5 transition md:whitespace-normal ${
                      active ? "bg-green-500 text-white shadow-lg shadow-green-500/25" : "text-slate-300 hover:bg-white/10 hover:text-white"
                    }`}
                  >
                    <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-sm ${active ? "bg-white/20" : "bg-white/5 group-hover:bg-white/10"}`}>{link.icon}</span>
                    <span>
                      <span className="block text-sm font-semibold leading-tight">{link.label}{link.href === "/notificaciones" && notifCount > 0 && <span className="ml-2 rounded-full bg-red-500 px-2 py-0.5 align-middle text-[10px] font-black text-white">{notifCount}</span>}</span>
                      <span className={`hidden text-[11px] md:block ${active ? "text-green-100" : "text-slate-500"}`}>{link.desc}</span>
                    </span>
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <ThemeToggle />

      <div className="mx-4 mb-5 hidden rounded-2xl border border-white/10 bg-white/5 p-4 md:block">
        {email && role ? (
          <>
            <p className="truncate text-xs font-semibold text-green-300">● {email}</p>
            <p className="mt-1 text-[11px] uppercase tracking-wider text-slate-400">Rol: {role}{role === "ADMIN" ? " · Desarrollador" : ""}</p>
            <button onClick={logout} className="mt-3 w-full rounded-xl bg-white/10 px-3 py-2 text-xs font-bold text-white transition hover:bg-red-500/20 hover:text-red-200">Cerrar sesión</button>
          </>
        ) : (
          <>
            <p className="text-xs font-semibold text-green-300">● Base de datos conectada</p>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-400">Tu información está guardada en la nube ✓</p>
            <Link href="/login" className="mt-3 block rounded-xl bg-green-500 px-3 py-2 text-center text-xs font-bold text-white">Iniciar sesión</Link>
          </>
        )}
      </div>
    </aside>
  );
}
