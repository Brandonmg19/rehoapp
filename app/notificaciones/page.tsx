import NotificacionesManager from "@/components/NotificacionesManager";
import AuthGuard from "@/components/AuthGuard";

export default function NotificacionesPage() {
  return (
    <AuthGuard>
      <NotificacionesManager />
    </AuthGuard>
  );
}
