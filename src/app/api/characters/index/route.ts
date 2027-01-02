import { NextRequest, NextResponse } from "next/server";
import {
  getCachedCatalogIndexMeta,
  getCachedCatalogIndexShard,
} from "@/lib/db";

const META_CACHE_CONTROL =
  "public, max-age=60, s-maxage=600, stale-while-revalidate=86400";
const SHARD_CACHE_CONTROL =
  "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800";

export async function GET(request: NextRequest) {
  const shardParam = request.nextUrl.searchParams.get("shard");

  try {
    if (shardParam === null) {
      const meta = await getCachedCatalogIndexMeta();
      return NextResponse.json(meta, {
        headers: {
          "Cache-Control": META_CACHE_CONTROL,
        },
      });
    }

    const trimmed = shardParam.trim();
    if (!/^\d+$/.test(trimmed)) {
      return NextResponse.json(
        { error: "Parameter shard harus berupa bilangan bulat non-negatif." },
        { status: 400 }
      );
    }

    const shardIndex = Number.parseInt(trimmed, 10);
    if (!Number.isSafeInteger(shardIndex) || shardIndex < 0) {
      return NextResponse.json(
        { error: "Parameter shard tidak valid." },
        { status: 400 }
      );
    }

    const meta = await getCachedCatalogIndexMeta();
    if (shardIndex >= meta.shardCount) {
      return NextResponse.json(
        {
          error: "Shard indeks katalog tidak ditemukan.",
          shardCount: meta.shardCount,
        },
        { status: 404 }
      );
    }

    const shard = await getCachedCatalogIndexShard(shardIndex);
    return NextResponse.json(shard, {
      headers: {
        "Cache-Control": SHARD_CACHE_CONTROL,
      },
    });
  } catch (err) {
    console.error("[GET /api/characters/index]", err);
    return NextResponse.json(
      { error: "Gagal membaca indeks katalog karakter." },
      { status: 500 }
    );
  }
}
