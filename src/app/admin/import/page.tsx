import { notFound } from "next/navigation";
import BulkImportStudio from "@/components/BulkImportStudio";
import { getCurrentUser } from "@/lib/auth";
import { getBackendEnvStatus, getSql } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function AdminBulkImportPage() {
  const envStatus = getBackendEnvStatus();
  const currentUser = envStatus.hasDatabaseUrl ? await getCurrentUser() : null;

  // Hard server-side block: non-SUPER_ADMIN receives HTTP 404
  if (envStatus.hasDatabaseUrl && currentUser?.role !== "SUPER_ADMIN") {
    notFound();
  }

  let initialTotal = 0;
  const sql = getSql();
  if (sql) {
    try {
      const rows = (await sql`
        SELECT COUNT(*)::int AS total FROM characters
      `) as Array<{ total: number }>;
      initialTotal = rows[0]?.total ?? 0;
    } catch {
      initialTotal = 0;
    }
  }

  return (
    <BulkImportStudio
      isLiveMode={envStatus.hasDatabaseUrl}
      initialTotalInDatabase={initialTotal}
    />
  );
}
