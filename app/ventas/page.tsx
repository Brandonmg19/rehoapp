import VentasManager from "@/components/VentasManager";
import AuthGuard from "@/components/AuthGuard";

export default function VentasPage() {
  return (
    <AuthGuard allowed={["ADMIN", "MANAGER", "VENDEDOR"]}>
      <VentasManager />
    </AuthGuard>
  );
}
