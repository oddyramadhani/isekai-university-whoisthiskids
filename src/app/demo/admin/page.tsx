import AdminPanel from "@/components/AdminPanel";

export default function DemoAdminPage() {
  return (
    <AdminPanel
      envStatus={{
        hasDatabaseUrl: false,
        hasDiscordAuth: false,
        superAdminCount: 1,
      }}
      currentUser={{
        id: "demo-admin",
        discordId: "000000000000000000",
        usernameSlug: "admin-demo",
        nickname: "Admin Demo",
        role: "SUPER_ADMIN",
      }}
    />
  );
}
