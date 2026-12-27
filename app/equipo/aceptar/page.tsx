import { Suspense } from "react";
import AceptarInvitacion from "@/components/AceptarInvitacion";

export default function AceptarPage() {
  return (
    <Suspense fallback={<main className="p-8 text-slate-500">Cargando invitación…</main>}>
      <AceptarInvitacion />
    </Suspense>
  );
}
