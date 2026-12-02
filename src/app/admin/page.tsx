import AdminPanel from "@/components/AdminPanel";
import { getBackendEnvStatus } from "@/lib/db";

export default function AdminPage() {
  const envStatus = getBackendEnvStatus();
  return <AdminPanel envStatus={envStatus} />;
}
