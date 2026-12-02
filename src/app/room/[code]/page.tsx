import LiveRoomClient from "@/components/LiveRoomClient";

export default async function RoomPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  return <LiveRoomClient code={code} />;
}
