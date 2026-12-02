import { notFound } from "next/navigation";
import AdminPanel from "@/components/AdminPanel";
import { getCurrentUser } from "@/lib/auth";
import { getBackendEnvStatus } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const envStatus = getBackendEnvStatus();
  const currentUser = envStatus.hasDatabaseUrl ? await getCurrentUser() : null;

  // Hard server-side block: non-SUPER_ADMIN cannot access /admin at all in live mode
  if (envStatus.hasDatabaseUrl && currentUser?.role !== "SUPER_ADMIN") {
    notFound();
  }

  return (
    <AdminPanel
      envStatus={envStatus}
      currentUser={
        currentUser
          ? {
              id: currentUser.id,
              discordId: currentUser.discordId,
              usernameSlug: currentUser.usernameSlug,
              nickname: currentUser.nickname,
              role: currentUser.role,
            }
          : null
      }
    />
  );
}
