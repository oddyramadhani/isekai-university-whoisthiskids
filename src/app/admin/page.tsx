import AdminPanel from "@/components/AdminPanel";
import { getCurrentUser } from "@/lib/auth";
import { getBackendEnvStatus } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const envStatus = getBackendEnvStatus();
  const currentUser = envStatus.hasDatabaseUrl ? await getCurrentUser() : null;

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
