"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { MODULE_KEYS, type Permissions, type CrudAction } from "@/components/AuthGuard";
import { PageHeader, StatCard, cardCls, inputCls, labelCls, btnPrimary } from "@/components/ui";

type Invitation = { id: string; email: string; role: string; token: string; is_used: boolean; expires_at: string; created_at: string };
type Profile = { id: string; email: string | null; full_name: string | null; role: string; is_active: boolean; permissions: Permissions | null };

const ROLES = ["ADMIN", "MANAGER", "ALMACENISTA", "VENDEDOR"] as const;
const PERMISSIONS: Record<string, string[]> = {
  ADMIN: ["Todo el sistema", "Equipo, Administración, Bitácora (Desarrollador)"],
  MANAGER: ["Inventario y almacenes", "Ventas, entregas, pedidos", "Reportes"],
  ALMACENISTA: ["Inventario", "Almacenes y traspasos", "Entregas y firma"],
  VENDEDOR: ["Ventas y notas de venta", "Pedidos", "Stock disponible al vender"],
};

export default function EquipoManager() {
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");
  const [form, setForm] = useState({ email: "", role: "VENDEDOR" });
  const [openPermId, setOpenPermId] = useState<string | null>(null);
  const [permDrafts, setPermDrafts] = useState<Record<string, Permissions>>({});

  function defaultPerms(role: string): Permissions {
    const modules: Record<string, boolean> = {};
    MODULE_KEYS.forEach((m) => { modules[m.key] = true; });
    if (role === "VENDEDOR") ["inventario", "almacenes", "entregas", "reportes", "equipo", "bitacora", "admin"].forEach((k) => { modules[k] = false; });
    if (role === "ALMACENISTA") ["ventas", "pedidos", "reportes", "equipo", "bitacora", "admin"].forEach((k) => { modules[k] = false; });
    if (role === "MANAGER") ["equipo", "bitacora", "admin"].forEach((k) => { modules[k] = false; });
    return { modules, actions: {} };
  }

  function draftFor(p: Profile): Permissions {
    return permDrafts[p.id] ?? p.permissions ?? defaultPerms(p.role);
  }

  function setDraftModule(p: Profile, key: string, value: boolean) {
    const cur = draftFor(p);
    setPermDrafts((prev) => ({ ...prev, [p.id]: { ...cur, modules: { ...(cur.modules ?? {}), [key]: value } } }));
  }

  function setDraftAction(p: Profile, module: string, action: CrudAction, value: boolean) {
    const cur = draftFor(p);
    setPermDrafts((prev) => ({ ...prev, [p.id]: { ...cur, actions: { ...(cur.actions ?? {}), [module]: { ...(cur.actions?.[module] ?? {}), [action]: value } } } }));
  }

  async function savePermissions(p: Profile) {
    setError(""); setOk("");
    const draft = draftFor(p);
    const { error } = await supabase.from("profiles").update({ permissions: draft }).eq("id", p.id);
    if (error) {
      if (/permission/i.test(error.message)) {
        setError("Falta activar la columna de permisos en la base de datos: copia el «SQL permisos» desde Administración y ejecútalo en Supabase → SQL Editor.");
      } else setError(error.message);
      return;
    }
    setOk(`Permisos de ${p.full_name ?? p.email ?? "usuario"} guardados. La persona los verá la próxima vez que inicie sesión.`);
    await load();
  }

  const load = useCallback(async () => {
    setLoading(true);
    const [i, p] = await Promise.all([
      supabase.from("invitations").select("*").order("created_at", { ascending: false }),
      supabase.from("profiles").select("*").order("created_at", { ascending: false }),
    ]);
    const firstError = [i, p].find((r) => r.error)?.error;
    setError(firstError ? firstError.message : "");
    setInvitations((i.data ?? []) as Invitation[]);
    setProfiles((p.data ?? []) as Profile[]);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  async function invite(e: React.FormEvent) {
    e.preventDefault(); setError(""); setOk("");
    const expires = new Date(); expires.setDate(expires.getDate() + 7);
    const token = crypto.randomUUID();
    const { error } = await supabase.from("invitations").insert({
      email: form.email.trim().toLowerCase(), role: form.role, token, expires_at: expires.toISOString(),
    });
    if (error) { setError(error.message); return; }
    const link = `${window.location.origin}/equipo/aceptar?token=${token}`;
    setOk(`Invitación creada para ${form.email}. Comparte este enlace (vence en 7 días): ${link}`);
    await navigator.clipboard?.writeText(link).catch(() => undefined);
    setForm({ email: "", role: "VENDEDOR" });
    await load();
  }

  async function copyLink(token: string) {
    await navigator.clipboard?.writeText(`${window.location.origin}/equipo/aceptar?token=${token}`);
    setOk("Enlace de invitación copiado al portapapeles.");
  }

  async function revoke(id: string) {
    if (!window.confirm("¿Revocar esta invitación? El enlace dejará de funcionar.")) return;
    const { error } = await supabase.from("invitations").delete().eq("id", id);
    if (error) { setError(error.message); return; }
    await load();
  }

  async function updateProfile(id: string, patch: Partial<Profile>) {
    const { error } = await supabase.from("profiles").update(patch).eq("id", id);
    if (error) { setError(error.message); return; }
    await load();
  }

  const pending = invitations.filter((i) => !i.is_used && new Date(i.expires_at) > new Date()).length;

  return (
    <main className="p-6 md:p-8">
      <PageHeader title="Equipo" description="Invita personas por enlace, asígnale un rol y controla qué puede ver y hacer cada uno." />

      {error && <div className="mb-5 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">{error}</div>}
      {ok && <div className="mb-5 break-all rounded-2xl border border-green-200 bg-green-50 px-4 py-3 text-sm font-medium text-green-700">{ok}</div>}

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-3">
        <StatCard label="Miembros activos" value={String(profiles.filter((p) => p.is_active).length)} tone="green" />
        <StatCard label="Invitaciones pendientes" value={String(pending)} tone="amber" hint="Vencen a los 7 días" />
        <StatCard label="Invitaciones aceptadas" value={String(invitations.filter((i) => i.is_used).length)} tone="blue" />
      </div>

      <div className="grid gap-6 xl:grid-cols-[420px_1fr]">
        <div className="space-y-6">
          <form onSubmit={invite} className={cardCls}>
            <h2 className="text-lg font-bold">✉ Invitar miembro</h2>
            <p className="mt-1 text-sm text-slate-500">Se genera un enlace único. La persona crea su cuenta y entra con el rol elegido.</p>
            <div className="mt-4 space-y-3">
              <div><label className={labelCls}>Correo</label><input required type="email" className={inputCls} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="persona@empresa.com" /></div>
              <div><label className={labelCls}>Rol</label>
                <select className={inputCls} value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>{ROLES.map((r) => <option key={r} value={r}>{r}</option>)}</select></div>
            </div>
            <button className={`${btnPrimary} mt-4 w-full`}>Crear invitación y copiar enlace</button>
          </form>

          <section className={cardCls}>
            <h2 className="font-bold">Roles y permisos</h2>
            <ul className="mt-3 space-y-3">
              {Object.entries(PERMISSIONS).map(([role, perms]) => (
                <li key={role} className="rounded-2xl bg-slate-50 p-3.5">
                  <p className="text-sm font-extrabold text-slate-900">{role}</p>
                  {perms.map((p) => <p key={p} className="text-sm text-slate-500">✓ {p}</p>)}
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-slate-400">Nota: el rol <b>ADMIN</b> actúa también como <b>Desarrollador</b> (ve Bitácora y Administración). Las pantallas se bloquean por rol al iniciar sesión.</p>
          </section>
        </div>

        <div className="space-y-6">
          <section className={cardCls}>
            <h2 className="text-lg font-bold">Miembros del equipo</h2>
            {loading ? <p className="mt-3 text-slate-500">Cargando…</p> : profiles.length === 0 ? (
              <p className="mt-3 rounded-2xl bg-slate-50 p-5 text-sm text-slate-500">Todavía no hay miembros registrados. Cuando alguien acepte una invitación, aparecerá aquí con su rol.</p>
            ) : (
              <ul className="mt-3 space-y-3">
                {profiles.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center gap-3 rounded-2xl bg-slate-50 p-4">
                    <span className="flex h-10 w-10 items-center justify-center rounded-full bg-green-100 font-bold text-green-700">{(p.full_name ?? p.email ?? "?").slice(0, 1).toUpperCase()}</span>
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-slate-900">{p.full_name ?? "Sin nombre"}</p>
                      <p className="text-sm text-slate-500">{p.email ?? ""}</p>
                    </div>
                    <select value={p.role} onChange={(e) => updateProfile(p.id, { role: e.target.value })} className="rounded-xl border border-slate-200 px-2 py-1.5 text-sm font-semibold">
                      {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
                    </select>
                    <button onClick={() => updateProfile(p.id, { is_active: !p.is_active })} className={`rounded-xl px-3 py-1.5 text-sm font-bold ${p.is_active ? "bg-green-100 text-green-700" : "bg-red-100 text-red-600"}`}>{p.is_active ? "Activo" : "Desactivado"}</button>
                    {p.role !== "ADMIN" && (
                      <button onClick={() => setOpenPermId(openPermId === p.id ? null : p.id)} className="btn3d rounded-xl bg-slate-900 px-3 py-1.5 text-sm font-bold text-white">
                        {openPermId === p.id ? "Cerrar permisos" : "🔐 Permisos por módulo"}
                      </button>
                    )}
                    {openPermId === p.id && p.role !== "ADMIN" && (
                      <div className="w-full rounded-2xl border border-slate-200 bg-white p-4">
                        <p className="text-sm font-bold text-slate-800">Qué puede ver y hacer {p.full_name ?? p.email}</p>
                        <p className="mt-1 text-xs text-slate-500">Desmarca un módulo para bloquear su pantalla. En cada módulo activo elige si puede crear, editar o eliminar. El rol sigue siendo el límite máximo: un VENDEDOR nunca entrará a módulos de su rol aunque los marques aquí.</p>
                        <div className="mt-3 space-y-1.5">
                          {MODULE_KEYS.map((m) => {
                            const draft = draftFor(p);
                            const enabled = draft.modules?.[m.key] !== false;
                            return (
                              <div key={m.key} className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl bg-slate-50 px-3 py-2 text-sm">
                                <label className="flex min-w-44 items-center gap-2 font-semibold text-slate-800">
                                  <input type="checkbox" checked={enabled} onChange={(e) => setDraftModule(p, m.key, e.target.checked)} className="h-4 w-4 accent-green-600" />
                                  {m.label}
                                </label>
                                {(["crear", "editar", "eliminar"] as CrudAction[]).map((a) => (
                                  <label key={a} className="flex items-center gap-1.5 text-slate-600">
                                    <input type="checkbox" disabled={!enabled} checked={(draft.actions?.[m.key]?.[a] ?? true) && enabled} onChange={(e) => setDraftAction(p, m.key, a, e.target.checked)} className="h-4 w-4 accent-green-600 disabled:opacity-40" />
                                    {a === "crear" ? "Crear" : a === "editar" ? "Editar" : "Eliminar"}
                                  </label>
                                ))}
                              </div>
                            );
                          })}
                        </div>
                        <button onClick={() => savePermissions(p)} className="btn3d mt-3 rounded-xl bg-green-600 px-4 py-2.5 text-sm font-bold text-white">Guardar permisos</button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className={cardCls}>
            <h2 className="text-lg font-bold">Invitaciones</h2>
            {invitations.length === 0 ? <p className="mt-3 text-sm text-slate-500">Sin invitaciones todavía.</p> : (
              <ul className="mt-3 space-y-3">
                {invitations.map((inv) => {
                  const expired = new Date(inv.expires_at) < new Date();
                  return (
                    <li key={inv.id} className="flex flex-wrap items-center gap-3 rounded-2xl bg-slate-50 p-4">
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-slate-900">{inv.email} <span className="rounded-full bg-slate-900 px-2 py-0.5 text-[10px] font-bold text-white">{inv.role}</span></p>
                        <p className="text-xs text-slate-400">{inv.is_used ? "Aceptada ✓" : expired ? "Vencida" : `Vence ${new Date(inv.expires_at).toLocaleDateString("es")}`}</p>
                      </div>
                      {!inv.is_used && !expired && <>
                        <button onClick={() => copyLink(inv.token)} className="rounded-lg bg-green-600 px-3 py-1.5 text-sm font-semibold text-white">Copiar enlace</button>
                        <button onClick={() => revoke(inv.id)} className="rounded-lg bg-red-50 px-3 py-1.5 text-sm font-semibold text-red-600">Revocar</button>
                      </>}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
