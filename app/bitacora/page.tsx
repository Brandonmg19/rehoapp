import BitacoraManager from "@/components/BitacoraManager";
import AuthGuard from "@/components/AuthGuard";

export default function BitacoraPage() {
  return (
    <AuthGuard allowed={["ADMIN"]}>
      <BitacoraManager />
    </AuthGuard>
  );
}
