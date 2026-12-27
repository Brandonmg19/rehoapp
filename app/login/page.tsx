import { Suspense } from "react";
import LoginForm from "@/components/LoginForm";

export default function LoginPage() {
  return (
    <Suspense fallback={<main className="p-8 text-slate-500">Cargando…</main>}>
      <LoginForm />
    </Suspense>
  );
}
