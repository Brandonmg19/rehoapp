import PedidosManager from "@/components/PedidosManager";
import AuthGuard from "@/components/AuthGuard";

export default function PedidosPage() {
  return (
    <AuthGuard allowed={["ADMIN", "MANAGER", "VENDEDOR"]}>
      <PedidosManager />
    </AuthGuard>
  );
}
