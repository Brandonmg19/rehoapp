import EntregasManager from "@/components/EntregasManager";
import AuthGuard from "@/components/AuthGuard";

export default function EntregasPage() {
  return (
    <AuthGuard allowed={["ADMIN", "MANAGER", "ALMACENISTA"]}>
      <EntregasManager />
    </AuthGuard>
  );
}
