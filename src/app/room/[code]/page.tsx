import LiveRoomClient from "@/components/LiveRoomClient";

export default async function RoomPage({
  params,
  searchParams,
}: {
  params: Promise<{ code: string }>;
  searchParams?: Promise<{ spectate?: string }>;
}) {
  const { code } = await params;
  const sp = searchParams ? await searchParams : undefined;
  const initialSpectate = sp?.spectate === "1" || sp?.spectate === "true";
  return <LiveRoomClient code={code} initialSpectate={initialSpectate} />;
}
