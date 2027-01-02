import { NextRequest, NextResponse } from "next/server";
import { getCurrentUserLight } from "@/lib/auth";
import {
  getSql,
  invalidateCharacterCache,
  mapDbCharacter,
  queryCharactersFromDb,
  type DbCharacterRow,
} from "@/lib/db";
import {
  TOP_DEFAULT_LIMIT,
  type CategoryId,
  type MediaType,
} from "@/data/preview-data";
import { sanitizeBannerUrl } from "@/lib/safe-bbcode-parser";

export async function GET(request: NextRequest) {
  const search = request.nextUrl.searchParams.get("search")?.trim() ?? "";
  const series = request.nextUrl.searchParams.get("series")?.trim() ?? "";
  const category = request.nextUrl.searchParams.get("category")?.trim() ?? "all";
  const rawCategories = request.nextUrl.searchParams.get("categories")?.trim() ?? "";
  const allowedCategories = rawCategories
    ? rawCategories
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
    : [];
  const rawIds = request.nextUrl.searchParams.get("ids")?.trim() ?? "";
  const requestedIds = rawIds
    ? rawIds
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 60)
    : [];
  const randomFlag = request.nextUrl.searchParams.get("random") === "1";
  const allFlag = request.nextUrl.searchParams.get("all") === "1";
  const rawLimit = request.nextUrl.searchParams.get("limit");
  const requestedLimit =
    rawLimit && /^\d+$/.test(rawLimit)
      ? Math.min(500, Math.max(1, Number.parseInt(rawLimit, 10)))
      : null;
  const rawOffset = request.nextUrl.searchParams.get("offset");
  const offset =
    rawOffset && /^\d+$/.test(rawOffset)
      ? Math.max(0, Number.parseInt(rawOffset, 10))
      : 0;

  const isDefaultTop20 =
    !allFlag &&
    !randomFlag &&
    !search &&
    !series &&
    category === "all" &&
    allowedCategories.length === 0 &&
    requestedIds.length === 0;

  const effectiveLimit =
    requestedLimit ??
    (randomFlag
      ? 1
      : isDefaultTop20
        ? TOP_DEFAULT_LIMIT
        : search || series
          ? 200
          : allFlag
            ? 80
            : 60);

  try {
    const result = await queryCharactersFromDb({
      search,
      series,
      category,
      allowedCategories,
      ids: requestedIds,
      random: randomFlag,
      offset,
      limit: effectiveLimit,
    });

    return NextResponse.json(
      {
        mode: result.mode,
        totalInDatabase: result.totalInDatabase,
        totalMatched: result.totalMatched,
        offset,
        hasMore:
          !randomFlag &&
          offset + result.characters.length < result.totalMatched,
        isDefaultTop20,
        uniqueSeries: result.uniqueSeries,
        characters: result.characters,
      },
      {
        headers: {
          "Cache-Control": randomFlag
            ? "no-store"
            : "public, max-age=120, s-maxage=600, stale-while-revalidate=3600",
        },
      }
    );
  } catch (err) {
    console.error("[GET /api/characters]", err);
    return NextResponse.json(
      { error: "Gagal membaca katalog karakter dari database." },
      { status: 500 }
    );
  }
}

const CATEGORY_MAP: Record<MediaType, { id: CategoryId; label: string }> = {
  Game: { id: "game-anime", label: "Game Anime Style" },
  Streamer: { id: "vtuber", label: "Streamer / VTuber" },
  Meme: { id: "anime-japan", label: "Anime & Kultur Jepang" },
  Anime: { id: "anime-japan", label: "Anime & Kultur Jepang" },
};

export async function POST(request: NextRequest) {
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
      { error: "Hanya Super Admin yang dapat menambah karakter ke database." },
      { status: 403 }
    );
  }

  try {
    const body = (await request.json()) as {
      id?: string;
      name?: string;
      origin?: string;
      mediaType?: MediaType;
      rating?: number;
      imageUrl?: string;
      aliases?: string[];
      traits?: string[];
      factSheet?: string;
      kanjiMark?: string;
      crestTone?: string;
      source?: string;
    };

    const name = body.name?.trim();
    const origin = body.origin?.trim();
    const mediaType: MediaType =
      body.mediaType && body.mediaType in CATEGORY_MAP
        ? body.mediaType
        : "Anime";

    if (!name || !origin) {
      return NextResponse.json(
        { error: "Nama karakter dan asal series wajib diisi." },
        { status: 400 }
      );
    }

    const safeImg = body.imageUrl?.trim()
      ? sanitizeBannerUrl(body.imageUrl)
      : null;
    if (body.imageUrl?.trim() && !safeImg) {
      return NextResponse.json(
        { error: "URL portrait harus diawali https:// yang valid." },
        { status: 400 }
      );
    }

    const id =
      body.id?.trim().replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64) ||
      `char_${Date.now()}`;
    const rating = Math.min(99, Math.max(50, Number(body.rating) || 85));
    const aliases = Array.isArray(body.aliases)
      ? body.aliases
          .filter((a): a is string => typeof a === "string")
          .map((a) => a.trim())
          .filter(Boolean)
          .slice(0, 8)
      : [];
    const traits = Array.isArray(body.traits)
      ? body.traits
          .filter((t): t is string => typeof t === "string")
          .map((t) => t.trim())
          .filter(Boolean)
          .slice(0, 4)
      : [mediaType, origin];
    const factSheet =
      body.factSheet?.trim().slice(0, 260) || `${name} dari ${origin}.`;
    const kanjiMark =
      (body.kanjiMark?.trim().slice(0, 2) || name.charAt(0)).toUpperCase();
    const crestTone =
      body.crestTone && /^#[0-9a-fA-F]{6}$/.test(body.crestTone)
        ? body.crestTone
        : "#F0C457";
    const cat = CATEGORY_MAP[mediaType];
    const source = body.source === "anilist" ? "anilist" : "admin";

    // Prevent duplicate character & disambiguate same name across different series
    const bareName = name.replace(/\s+\([^)]+\)$/, "").trim();
    const seriesSuffixRegex = "\\s+\\([^)]+\\)$";
    const existingSameName = (await sql`
      SELECT id, name, origin
      FROM characters
      WHERE LOWER(REGEXP_REPLACE(name, ${seriesSuffixRegex}, '')) = ${bareName.toLowerCase()}
        AND id <> ${id}
    `) as Array<{ id: string; name: string; origin: string }>;

    const duplicateSameSeries = existingSameName.find(
      (ex) =>
        ex.origin.toLowerCase().includes(origin.toLowerCase().slice(0, 10)) ||
        origin.toLowerCase().includes(ex.origin.toLowerCase().slice(0, 10))
    );
    if (duplicateSameSeries) {
      return NextResponse.json(
        {
          error: `"${duplicateSameSeries.name}" dari ${duplicateSameSeries.origin} sudah ada di database.`,
        },
        { status: 409 }
      );
    }

    let finalName = name;
    let finalAliases = aliases;
    if (existingSameName.length > 0) {
      const shortOrig = (o: string) => {
        const c = o.replace(/\s*\(TV\)\s*$/i, "").trim();
        return c.length > 26 ? `${c.slice(0, 24).trim()}…` : c;
      };
      finalName = `${bareName} (${shortOrig(origin)})`;
      if (!finalAliases.some((a) => a.toLowerCase() === bareName.toLowerCase())) {
        finalAliases = [bareName, ...finalAliases].slice(0, 8);
      }
      await Promise.all(
        existingSameName
          .filter((ex) => !/\([^)]+\)$/.test(ex.name))
          .map(
            (ex) =>
              sql`UPDATE characters SET name = ${`${bareName} (${shortOrig(ex.origin)})`} WHERE id = ${ex.id}`
          )
      );
    }

    const rows = (await sql`
      INSERT INTO characters (
        id, name, aliases, origin, media_type, category, category_label,
        kanji_mark, traits, fact_sheet, crest_tone, rating, image_url, source
      )
      VALUES (
        ${id}, ${finalName}, ${finalAliases}, ${origin}, ${mediaType}, ${cat.id}, ${cat.label},
        ${kanjiMark}, ${traits}, ${factSheet}, ${crestTone}, ${rating}, ${safeImg}, ${source}
      )
      ON CONFLICT (id) DO UPDATE SET
        name = EXCLUDED.name,
        aliases = EXCLUDED.aliases,
        origin = EXCLUDED.origin,
        media_type = EXCLUDED.media_type,
        category = EXCLUDED.category,
        category_label = EXCLUDED.category_label,
        kanji_mark = EXCLUDED.kanji_mark,
        traits = EXCLUDED.traits,
        crest_tone = EXCLUDED.crest_tone,
        rating = EXCLUDED.rating,
        image_url = EXCLUDED.image_url,
        fact_sheet = EXCLUDED.fact_sheet
      RETURNING id, name, aliases, origin, media_type, category, category_label,
                kanji_mark, traits, fact_sheet, crest_tone, rating, image_url
    `) as DbCharacterRow[];

    await invalidateCharacterCache();
    return NextResponse.json({ character: mapDbCharacter(rows[0]) });
  } catch {
    return NextResponse.json(
      { error: "Gagal menyimpan karakter ke database." },
      { status: 500 }
    );
  }
}
