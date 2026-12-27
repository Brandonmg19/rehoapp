"use client";

import { useEffect, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

export type Role = "ADMIN" | "MANAGER" | "ALMACENISTA" | "VENDEDOR";

export const ALL_ROLES: Role[] = ["ADMIN", "MANAGER", "ALMACENISTA", "VENDEDOR"];

export function useSessionRole() {
  const [role, setRole] = useState<Role | null>(null);
  const [email, setEmail] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const { data } = await supabase.auth.getSession();
      const user = data.session?.user;
      if (!user) { if (!cancelled) setReady(true); return; }
      setEmail(user.email ?? null);
      const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).single();
      if (!cancelled) {
        setRole((profile?.role as Role) ?? "VENDEDOR");
        setReady(true);
      }
    }
    load();
    const { data: listener } = supabase.auth.onAuthStateChange(() => { load(); });
    return () => { cancelled = true; listener.subscription.unsubscribe(); };
  }, []);

  return { role, email, ready };
}

export default function AuthGuard({ children, allowed }: { children: ReactNode; allowed?: Role[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const { role, ready } = useSessionRole();
  const [hasSession, setHasSession] = useState<boolean | null>(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setHasSession(!!data.session?.user));
  }, []);

  useEffect(() => {
    if (hasSession === false) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
  }, [hasSession, pathname, router]);

  if (hasSession === null || !ready) {
    return (
      <main className="flex min-h-[60vh] items-center justify-center p-8">
        <div className="text-center">
          <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-green-200 border-t-green-600" />
          <p className="mt-4 text-sm font-medium text-slate-500">Verificando tu sesión…</p>
        </div>
      </main>
    );
  }

  if (!hasSession) return null;

  const allowedRoles = allowed ?? ALL_ROLES;
  if (role && !allowedRoles.includes(role)) {
    return (
      <main className="p-6 md:p-8">
        <div className="rounded-3xl border border-amber-200 bg-amber-50 p-8 text-center">
          <p className="text-4xl">🔒</p>
          <h1 className="mt-3 text-xl font-extrabold text-slate-900">Acceso restringido</h1>
          <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">
            Tu rol <b>{role}</b> no tiene permiso para este módulo. Roles permitidos: {allowedRoles.join(", ")}.
            Si crees que es un error, pide a un Administrador que revise tu acceso en Equipo.
          </p>
          <button onClick={() => router.replace("/")} className="mt-5 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white">← Volver al Panel</button>
        </div>
      </main>
    );
  }

  return <>{children}</>;
}
