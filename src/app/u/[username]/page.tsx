import PublicProfileRoute from "@/components/PublicProfileRoute";

export default async function UserProfilePage({
  params,
}: {
  params: Promise<{ username: string }>;
}) {
  const { username } = await params;
  return <PublicProfileRoute username={username} />;
}
