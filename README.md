# Isekai University - Who is this kids??

A real-time multiplayer secret-identity ("Who Am I?") web game themed around **Anime, Game, and VTuber** characters. Built with Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS, PostgreSQL, and Discord OAuth2.

## Features

### Multiplayer Rooms (`/room/[code]`)
- **Classic Mode:** Players sit around a virtual table, secretly assign characters to each other, ask yes/no questions, and race to guess their own hidden identity.
- **Reverse Mode:** One Responder holds a single secret character and answers questions (`Ya / Mendekati / Tidak / Tidak Tahu`) while all other players race to guess it.
- **Draft Battle:** Each player drafts 3 characters from a random pool of 9. Squads are scored by character rating, category/series synergy bonuses, and a tactical counter triangle (`Anime > VTuber > Game > Anime`).
- **Room Controls:** Turn-based or Free-Flow rhythm, server-synced turn timer (`2 min / 2.5 min / Free`), lives limit, category packs, **Custom Room Pack** (12+ custom characters), **Taboo Mode** (forbidden words), **Spectator Mode** (`?spectate=1`, anti-spoiler), Web Audio SFX toggle, and automatic Discord session reconnection.

### Solo & Community Modes
- **Daily Challenge (`/daily`):** Wordle-style daily secret character (resets `00:00 WIB`), up to 8 guesses with attribute comparisons (Category, Series, Rating direction, shared Traits), progressive clues, daily streak tracking, and unlockable cosmetic profile banners.
- **Weekly Bracket Tournaments (`/tournaments`):** Single-elimination 1v1 brackets (`4 / 8 / 16` players) with configurable **per-round themes** (Isekai, Romance, Shonen, Game & Gacha, VTuber, Pokémon, All-Star), automatic themed match room creation, live spectator links, admin walkover controls, and automatic champion title grants.

### Profiles, Catalog, & Admin
- **Public Profiles (`/u/[username]`):** Customizable banner, avatar, safe BBCode bio, Oshi showcase, **Unlocked Card Collection**, **9 Achievements**, **Series Mastery** tiers, recent match history, and 1-click **Share Result Card** (PNG download & text copy).
- **Character Catalog (`/characters`):** Search across character names, aliases, traits, and series with diacritic/punctuation normalization, English-Romaji synonym matching, pagination, and real-world card difficulty tiers (`Mudah / Sedang / Sulit / Legendaris`).
- **Super Admin Console (`/admin`):** Manage custom titles, view server statistics & hardest cards, manually add/delete characters, and bulk-import characters from AniList, PokéAPI, Holodex (VTubers), and game rosters.

## Tech Stack

- **Framework:** Next.js 15 (App Router), React 19, TypeScript
- **Styling:** Tailwind CSS v4
- **Database:** PostgreSQL Serverless (`@neondatabase/serverless`)
- **Authentication:** Discord OAuth2 + HMAC-signed HTTP-only session cookies

## Getting Started

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment variables

Copy `.env.example` to `.env.local` and fill in your credentials:

```env
DATABASE_URL=""
AUTH_SECRET="replace-with-random-32-byte-secret"
DISCORD_CLIENT_ID=""
DISCORD_CLIENT_SECRET=""
SUPER_ADMIN_DISCORD_IDS=""
HOLODEX_API_KEY="" # optional, for VTuber bulk import in /admin
```

> Without `DATABASE_URL`, the app still boots in local preview mode on `/` with starter sample data.

### 3. Initialize database schema

Run `db/schema.sql` against your PostgreSQL database. Auxiliary tables (`character_stats`, `tournaments`) and starter characters are created automatically on first request.

### 4. Run locally

```bash
npm run dev
```

Open `http://localhost:3000` in your browser.

## Scripts & Verification

```bash
# Type check
npx tsc --noEmit

# Run unit tests (Node 22+ built-in test runner)
node --test src/lib/room-helpers.test.ts src/lib/safe-bbcode.test.ts src/data/preview-data.test.ts src/lib/character-search.test.ts src/lib/progression.test.ts src/lib/draft-battle.test.ts src/lib/tournament-engine.test.ts

# Production build
npm run build
```

## Project Structure

```text
src/
  app/
    page.tsx                  # Home, quick room entry, leaderboard
    room/[code]/page.tsx      # Live multiplayer room & spectator view
    daily/page.tsx            # Daily Challenge (Wordle-style)
    tournaments/page.tsx      # Weekly bracket tournaments
    characters/page.tsx       # Searchable character catalog
    u/[username]/page.tsx     # Public player profile
    admin/page.tsx            # Super Admin console & bulk import
    api/                      # Route handlers (auth, rooms, daily, tournaments, characters, admin)
  components/                 # Client UI components
  data/                       # Starter character catalog & fuzzy matching
  lib/                        # Search, progression, draft battle, tournament engine, DB & auth helpers
db/
  schema.sql                  # Core PostgreSQL schema
```
