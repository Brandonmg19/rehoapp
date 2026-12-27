import { Suspense } from "react";
import EquipoManager from "@/components/EquipoManager";
import AuthGuard from "@/components/AuthGuard";

export default function EquipoPage() {
  return (
    <AuthGuard allowed={["ADMIN"]}>
      <Suspense fallback={<main className="p-8 text-slate-500">Cargando equipo…</main>}>
        <EquipoManager />
      </Suspense>
    </AuthGuard>
  );
}
