import { Suspense } from "react";
import ReportesManager from "@/components/ReportesManager";
import AuthGuard from "@/components/AuthGuard";

export default function ReportesPage() {
  return (
    <AuthGuard allowed={["ADMIN", "MANAGER"]}>
      <Suspense fallback={<main className="p-8 text-slate-500">Cargando reportes…</main>}>
        <ReportesManager />
      </Suspense>
    </AuthGuard>
  );
}
