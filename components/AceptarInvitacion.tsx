"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { cardCls, inputCls, labelCls, btnPrimary } from "@/components/ui";

export default function AceptarInvitacion() {
  const params = useSearchParams();
  const router = useRouter();
  const token = params.get("token") ?? "";
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<string | null>(null);
  const [invitedEmail, setInvitedEmail] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      if (!token) { setError("Este enlace no tiene código de invitación."); setLoading(false); return; }
      const { data, error } = await supabase.from("invitations").select("*").eq("token", token).single();
      if (error || !data) { setError("Invitación no encontrada. Pide un enlace nuevo."); setLoading(false); return; }
      if (data.is_used) { setError("Esta invitación ya fue usada."); setLoading(false); return; }
      if (new Date(data.expires_at) < new Date()) { setError("Esta invitación venció. Pide un enlace nuevo."); setLoading(false); return; }
      setRole(data.role); setInvitedEmail(data.email); setEmail(data.email); setLoading(false);
    })();
  }, [token]);

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setSaving(true); setError("");
    try {
      const { data: inv } = await supabase.from("invitations").select("*").eq("token", token).single();
      if (!inv) throw new Error("Invitación no encontrada.");
      const { data: authData, error: ae } = await supabase.auth.signUp({ email: email.trim().toLowerCase(), password });
      if (ae) throw new Error(ae.message);
      const userId = authData.user?.id;
      if (!userId) throw new Error("Supabase no devolvió el usuario. Revisa si debes confirmar el correo y vuelve a intentarlo.");
      const { error: pe } = await supabase.from("profiles").insert({ id: userId, email: email.trim().toLowerCase(), full_name: name.trim() || null, role: inv.role, is_active: true });
      if (pe) throw new Error(pe.message);
      await supabase.from("invitations").update({ is_used: true }).eq("id", inv.id);
      router.push("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al crear la cuenta.");
    } finally { setSaving(false); }
  }

  return (
    <main className="mx-auto max-w-md p-6 md:p-8">
      <form onSubmit={submit} className={`${cardCls} mt-10`}>
        <p className="text-2xl font-black">reho<span className="text-green-600">app</span></p>
        <h1 className="mt-3 text-xl font-extrabold text-slate-900">Aceptar invitación</h1>
        <p className="mt-1 text-sm text-slate-500">
          {loading ? "Verificando enlace…" : role ? <>Te invitaron como <b>{invitedEmail}</b> con rol <b>{role}</b>. Crea tu cuenta:</> : "Revisa el enlace con tu equipo."}
        </p>
        {error && <div className="mt-4 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">{error}</div>}
        <div className="mt-4 space-y-3">
          <div><label className={labelCls}>Nombre completo</label><input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="Tu nombre" /></div>
          <div><label className={labelCls}>Correo</label><input required type="email" className={inputCls} value={email} onChange={(e) => setEmail(e.target.value)} /></div>
          <div><label className={labelCls}>Contraseña</label><input required type="password" minLength={6} className={inputCls} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Mínimo 6 caracteres" /></div>
        </div>
        <button disabled={saving || loading || !role} className={`${btnPrimary} mt-5 w-full`}>{saving ? "Creando cuenta…" : "Crear cuenta y entrar"}</button>
      </form>
    </main>
  );
}
