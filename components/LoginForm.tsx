"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { cardCls, inputCls, labelCls, btnPrimary } from "@/components/ui";

export default function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get("next") || "/";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [isFirstAdmin, setIsFirstAdmin] = useState(false);
  const [adminForm, setAdminForm] = useState({ name: "", email: "", password: "" });

  useEffect(() => {
    (async () => {
      const { data: session } = await supabase.auth.getSession();
      if (session.session?.user) { router.replace(next); return; }
      const { count, error } = await supabase.from("profiles").select("*", { count: "exact", head: true });
      if (!error && (count ?? 0) === 0) setIsFirstAdmin(true);
    })();
  }, [next, router]);

  async function signIn(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setError("");
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
    if (error) { setError(error.message); setBusy(false); return; }
    router.replace(next);
    router.refresh();
  }

  async function createFirstAdmin(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setError("");
    try {
      const { data, error } = await supabase.auth.signUp({ email: adminForm.email.trim().toLowerCase(), password: adminForm.password });
      if (error) throw new Error(error.message);
      const userId = data.user?.id;
      if (!userId) throw new Error("No se pudo crear el usuario. Inténtalo de nuevo.");
      const { error: pe } = await supabase.from("profiles").insert({
        id: userId, email: adminForm.email.trim().toLowerCase(), full_name: adminForm.name.trim() || null, role: "ADMIN", is_active: true,
      });
      if (pe) throw new Error(pe.message);
      router.replace("/");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al crear la cuenta administradora.");
    } finally { setBusy(false); }
  }

  return (
    <main className="mx-auto max-w-md p-6">
      <form onSubmit={signIn} className={`${cardCls} mt-10 shadow-lg`}>
        <p className="text-center text-3xl font-black">reho<span className="text-green-600">app</span></p>
        <h1 className="mt-2 text-center text-lg font-extrabold text-slate-900">Iniciar sesión</h1>
        <p className="mt-1 text-center text-sm text-slate-500">Ingresa con tu correo del equipo para continuar.</p>
        {error && <div className="mt-4 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">{error}</div>}
        <div className="mt-5 space-y-3">
          <div><label className={labelCls}>Correo</label><input required type="email" className={inputCls} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="tu@empresa.com" /></div>
          <div><label className={labelCls}>Contraseña</label><input required type="password" className={inputCls} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Tu contraseña" /></div>
        </div>
        <button disabled={busy} className={`${btnPrimary} mt-5 w-full py-3`}>{busy ? "Ingresando…" : "Entrar al sistema"}</button>
        <p className="mt-4 text-center text-xs text-slate-400">¿Te invitaron? Usa el enlace de invitación que te envió tu administrador (Equipo → Invitar).</p>
      </form>

      {isFirstAdmin && (
        <form onSubmit={createFirstAdmin} className={`${cardCls} mt-6 border-2 border-green-300 shadow-lg`}>
          <h2 className="font-extrabold text-slate-900">👑 Primera vez: crea tu cuenta Administradora</h2>
          <p className="mt-1 text-sm text-slate-500">Todavía no hay usuarios en el sistema. Esta cuenta tendrá rol <b>ADMIN / Desarrollador</b> (acceso total, incluye Bitácora). Crea una contraseña segura y guárdala.</p>
          {error && <div className="mt-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">{error}</div>}
          <div className="mt-4 space-y-3">
            <div><label className={labelCls}>Tu nombre</label><input className={inputCls} value={adminForm.name} onChange={(e) => setAdminForm({ ...adminForm, name: e.target.value })} /></div>
            <div><label className={labelCls}>Correo administrador</label><input required type="email" className={inputCls} value={adminForm.email} onChange={(e) => setAdminForm({ ...adminForm, email: e.target.value })} /></div>
            <div><label className={labelCls}>Contraseña (mín. 6)</label><input required type="password" minLength={6} className={inputCls} value={adminForm.password} onChange={(e) => setAdminForm({ ...adminForm, password: e.target.value })} /></div>
          </div>
          <button disabled={busy} className="mt-5 w-full rounded-xl bg-slate-900 py-3 text-sm font-bold text-white hover:bg-slate-700 disabled:opacity-50">Crear cuenta ADMIN</button>
        </form>
      )}
    </main>
  );
}
