import AlmacenesManager from "@/components/AlmacenesManager";
import AuthGuard from "@/components/AuthGuard";

export default function AlmacenesPage() {
  return (
    <AuthGuard allowed={["ADMIN", "MANAGER", "ALMACENISTA"]}>
      <AlmacenesManager />
    </AuthGuard>
  );
}
