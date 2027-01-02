import { NextRequest, NextResponse } from "next/server";
import { getCurrentUserLight } from "@/lib/auth";
import { getSql, invalidateCharacterCache } from "@/lib/db";

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const sql = getSql();
  if (!sql) {
    return NextResponse.json(
      { error: "DATABASE_URL belum dikonfigurasi." },
      { status: 503 }
    );
  }

  const user = await getCurrentUserLight();
  if (!user || user.role !== "SUPER_ADMIN") {
    return NextResponse.json(
      { error: "Hanya Super Admin yang dapat menghapus karakter." },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  try {
    await sql`DELETE FROM characters WHERE id = ${id}`;
    await invalidateCharacterCache();
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: "Karakter sedang dipakai di room aktif dan tidak dapat dihapus." },
      { status: 409 }
    );
  }
}
