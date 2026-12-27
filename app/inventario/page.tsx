import InventarioManager from "@/components/InventarioManager";
import AuthGuard from "@/components/AuthGuard";

export default function InventarioPage() {
  return (
    <AuthGuard allowed={["ADMIN", "MANAGER", "ALMACENISTA"]}>
      <InventarioManager />
    </AuthGuard>
  );
}
