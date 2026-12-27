import AdminManager from "@/components/AdminManager";
import AuthGuard from "@/components/AuthGuard";

export default function AdminPage() {
  return (
    <AuthGuard allowed={["ADMIN"]}>
      <AdminManager />
    </AuthGuard>
  );
}
