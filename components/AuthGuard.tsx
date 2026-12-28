"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

export type Role = "ADMIN" | "MANAGER" | "ALMACENISTA" | "VENDEDOR";
export type CrudAction = "crear" | "editar" | "eliminar";
export type Permissions = {
  modules?: Record<string, boolean>;
  actions?: Record<string, Partial<Record<CrudAction, boolean>>>;
};

export const ALL_ROLES: Role[] = ["ADMIN", "MANAGER", "ALMACENISTA", "VENDEDOR"];

export const MODULE_KEYS = [
  { key: "inventario", label: "Inventario" },
  { key: "almacenes", label: "Almacenes" },
  { key: "ventas", label: "Ventas" },
  { key: "entregas", label: "Entregas y envíos" },
  { key: "pedidos", label: "Pedidos" },
  { key: "reportes", label: "Reportes" },
  { key: "equipo", label: "Equipo" },
  { key: "bitacora", label: "Bitácora" },
  { key: "admin", label: "Administración" },
] as const;

type AuthCtx = {
  role: Role | null;
  email: string | null;
  permissions: Permissions | null;
  can: (module: string, action?: CrudAction) => boolean;
};

const AuthContext = createContext<AuthCtx>({ role: null, email: null, permissions: null, can: () => true });
export function useAuth() {
  return useContext(AuthContext);
}

export function useSessionRole() {
  const [role, setRole] = useState<Role | null>(null);
  const [email, setEmail] = useState<string | null>(null);
  const [permissions, setPermissions] = useState<Permissions | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const { data } = await supabase.auth.getSession();
      const user = data.session?.user;
      if (!user) { if (!cancelled) { setRole(null); setPermissions(null); setReady(true); } return; }
      setEmail(user.email ?? null);
      const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).single();
      if (cancelled) return;
      setRole((profile?.role as Role) ?? "VENDEDOR");
      // Permisos por usuario (columna opcional: si aún no existe en BD, se ignora)
      const { data: permData, error: permError } = await supabase.from("profiles").select("permissions").eq("id", user.id).single();
      if (!cancelled && !permError && permData?.permissions && Object.keys(permData.permissions as object).length > 0) {
        setPermissions(permData.permissions as Permissions);
      } else if (!cancelled) {
        setPermissions(null);
      }
      setReady(true);
    }
    load();
    const { data: listener } = supabase.auth.onAuthStateChange(() => { load(); });
    return () => { cancelled = true; listener.subscription.unsubscribe(); };
  }, []);

  return { role, email, permissions, ready };
}

function moduleKeyFromPath(pathname: string): string {
  const seg = pathname.split("/").filter(Boolean)[0];
  return seg ?? "panel";
}

export default function AuthGuard({ children, allowed }: { children: ReactNode; allowed?: Role[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const { role, email, permissions, ready } = useSessionRole();
  const [hasSession, setHasSession] = useState<boolean | null>(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setHasSession(!!data.session?.user));
  }, []);

  useEffect(() => {
    if (hasSession === false) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
  }, [hasSession, pathname, router]);

  const can = useCallback((module: string, action?: CrudAction) => {
    if (!permissions) return true;
    if (permissions.modules && permissions.modules[module] === false) return false;
    if (action && permissions.actions?.[module]?.[action] === false) return false;
    return true;
  }, [permissions]);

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

  const moduleKey = moduleKeyFromPath(pathname);
  const roleAllowed = !allowed || (role ? allowed.includes(role) : false);
  const moduleAllowed = moduleKey === "panel" || can(moduleKey);

  if (role && (!roleAllowed || !moduleAllowed)) {
    return (
      <main className="p-6 md:p-8">
        <div className="rounded-3xl border border-amber-200 bg-amber-50 p-8 text-center">
          <p className="text-4xl">🔒</p>
          <h1 className="mt-3 text-xl font-extrabold text-slate-900">Acceso restringido</h1>
          <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">
            Tu rol <b>{role}</b> no tiene permiso para este módulo{!moduleAllowed && roleAllowed ? " (lo desactivó tu administrador en Equipo)" : ""}.
            Si crees que es un error, pide a un Administrador que revise tu acceso.
          </p>
          <button onClick={() => router.replace("/")} className="btn3d mt-5 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white">← Volver al Panel</button>
        </div>
      </main>
    );
  }

  return (
    <AuthContext.Provider value={{ role, email, permissions, can }}>
      {children}
    </AuthContext.Provider>
  );
}
