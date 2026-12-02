import { NextRequest, NextResponse } from "next/server";

interface AniListCharacterNode {
  id: number;
  favourites: number;
  name: {
    full: string;
    native?: string | null;
    alternative?: string[] | null;
  };
  image?: {
    large?: string | null;
  } | null;
  description?: string | null;
  media?: {
    nodes?: Array<{
      title?: {
        romaji?: string | null;
        english?: string | null;
      } | null;
    }> | null;
  } | null;
}

const ANILIST_QUERY = `
query ($search: String, $perPage: Int) {
  Page(page: 1, perPage: $perPage) {
    characters(search: $search, sort: FAVOURITES_DESC) {
      id
      favourites
      name {
        full
        native
        alternative
      }
      image {
        large
      }
      description(asHtml: false)
      media(perPage: 1, sort: POPULARITY_DESC) {
        nodes {
          title {
            romaji
            english
          }
        }
      }
    }
  }
}
`;

function cleanDescription(raw?: string | null): string {
  if (!raw) return "Karakter anime dari database AniList.";
  return raw
    .replace(/~!([\s\S]*?)!~/g, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[*_~`#>]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 180);
}

/**
 * Proxies AniList GraphQL character search so Super Admin (and future backend sync)
 * can import real anime characters with official high-res portrait URLs & aliases.
 */
export async function GET(request: NextRequest) {
  const search = request.nextUrl.searchParams.get("search")?.trim() ?? "";
  if (search.length < 2) {
    return NextResponse.json(
      { error: "Masukkan minimal 2 karakter untuk mencari di AniList." },
      { status: 400 }
    );
  }

  try {
    const response = await fetch("https://graphql.anilist.co", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        query: ANILIST_QUERY,
        variables: { search, perPage: 8 },
      }),
      next: { revalidate: 300 },
    });

    if (!response.ok) {
      return NextResponse.json(
        { error: `AniList merespons dengan status ${response.status}.` },
        { status: 502 }
      );
    }

    const payload = (await response.json()) as {
      data?: { Page?: { characters?: AniListCharacterNode[] } };
    };

    const nodes = payload.data?.Page?.characters ?? [];
    const results = nodes.map((node) => {
      const mediaTitle =
        node.media?.nodes?.[0]?.title?.english ||
        node.media?.nodes?.[0]?.title?.romaji ||
        "Anime";
      const aliases = Array.from(
        new Set(
          [
            ...(node.name.alternative ?? []),
            node.name.native ?? "",
          ]
            .map((v) => v.trim())
            .filter(Boolean)
        )
      ).slice(0, 5);

      const score = Math.min(
        99,
        Math.max(70, Math.round(70 + Math.log10(Math.max(10, node.favourites)) * 6))
      );

      return {
        id: `anilist-${node.id}`,
        name: node.name.full,
        aliases,
        origin: mediaTitle,
        mediaType: "Anime" as const,
        category: "anime-japan" as const,
        categoryLabel: "Anime & Kultur Jepang",
        kanjiMark: (node.name.native?.trim().charAt(0) || node.name.full.charAt(0)).toUpperCase(),
        traits: [mediaTitle, `AniList #${node.id}`, `${node.favourites.toLocaleString()} favs`],
        factSheet: cleanDescription(node.description),
        crestTone: "#A8C3E6",
        previewRating: score,
        imageUrl: node.image?.large ?? undefined,
      };
    });

    return NextResponse.json({ results });
  } catch {
    return NextResponse.json(
      { error: "Gagal menghubungi AniList API. Periksa koneksi internet." },
      { status: 502 }
    );
  }
}
