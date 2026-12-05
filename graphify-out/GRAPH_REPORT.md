# Graph Report - isekai-web-game  (2026-12-05)

## Corpus Check
- 61 files · ~350,885 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 2 file(s) not represented in the graph (top: .example 1, (none) 1)

## Summary
- 505 nodes · 1306 edges · 19 communities (16 shown, 3 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS · INFERRED: 4 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- App Routes & Server APIs
- Admin Panel & User Profiles
- Database Scripts & Seeders
- Bulk Sync & Dedup Engine
- Live Multiplayer Room UI
- Package Dependencies
- Game & NPC API Adapters
- UI Icons & Shared Primitives
- Home App & Room Reconnect
- TypeScript Configuration
- Character Catalog & Custom Pack
- Fuzzy Guess & Preview Data
- Interactive Tutorial Modal
- TCG Identity Cards
- Bulk Import Studio UI
- Root Layout & Typography
- AniList Search Route
- PostCSS Configuration
- Project README

## God Nodes (most connected - your core abstractions)
1. `PreviewApp()` - 51 edges
2. `LiveRoomClient()` - 47 edges
3. `getSql()` - 37 edges
4. `PreviewCharacter` - 33 edges
5. `getCurrentUser()` - 30 edges
6. `next` - 28 edges
7. `AdminPanel()` - 22 edges
8. `compilerOptions` - 16 edges
9. `react` - 15 edges
10. `BulkImportStudio()` - 15 edges

## Surprising Connections (you probably didn't know these)
- `StagedCharacterItem` --inherits--> `PreviewCharacter`  [EXTRACTED]
  src/app/api/admin/characters/bulk-sync/route.ts → src/data/preview-data.ts
- `StagedCharacter` --inherits--> `PreviewCharacter`  [EXTRACTED]
  src/components/BulkImportStudio.tsx → src/data/preview-data.ts
- `RevealedCardProps` --references--> `PreviewCharacter`  [EXTRACTED]
  src/components/StudentTarotCard.tsx → src/data/preview-data.ts
- `AdminBulkImportPage()` --calls--> `BulkImportStudio()`  [EXTRACTED]
  src/app/admin/import/page.tsx → src/components/BulkImportStudio.tsx
- `AdminPage()` --calls--> `AdminPanel()`  [EXTRACTED]
  src/app/admin/page.tsx → src/components/AdminPanel.tsx

## Import Cycles
- None detected.

## Communities (19 total, 3 thin omitted)

### Community 0 - "App Routes & Server APIs"
Cohesion: 0.06
Nodes (88): nextConfig, next, AdminBulkImportPage(), dynamic, AdminPage(), dynamic, GET(), PATCH() (+80 more)

### Community 1 - "Admin Panel & User Profiles"
Cohesion: 0.05
Nodes (60): UserProfilePage(), AdminCurrentUser, AdminPanel(), handleAddCharacterToCatalog(), handleCreateManualCharacter(), handleRemoveCustomCharacter(), handleSaveTitle(), persistNext() (+52 more)

### Community 2 - "Database Scripts & Seeders"
Cohesion: 0.07
Nodes (42): buildSqlBatch(), CATEGORY_META, cleanDesc(), DB_DIR, __dirname, fetchRestoredIconicCharacters(), isOfficialPortrait(), main() (+34 more)

### Community 3 - "Bulk Sync & Dedup Engine"
Cohesion: 0.10
Nodes (33): AniNode, CATEGORY_META, classifyAgainstExisting(), cleanDesc(), detectCategory(), ExistingDbRow, favsToRating(), GAME_PATTERNS (+25 more)

### Community 4 - "Live Multiplayer Room UI"
Cohesion: 0.15
Nodes (24): RoomPage(), ACTIVE_ROOM_STORAGE_KEY, LiveRoomClient(), handleAskQuestion(), handleCancelGame(), handleForfeit(), handleLeaveRoom(), handleSubmitGuess() (+16 more)

### Community 5 - "Package Dependencies"
Cohesion: 0.09
Nodes (28): dependencies, @neondatabase/serverless@^1.2.2, next@^15.3.0, react@^19.0.0, react-dom@^19.0.0, devDependencies, tailwindcss@^4.1.0, @tailwindcss/postcss@^4.1.0 (+20 more)

### Community 6 - "Game & NPC API Adapters"
Cohesion: 0.19
Nodes (25): buildNameAliases(), fetchAniListGameNpcs(), fetchArknights(), fetchArknightsEndfield(), fetchAzurLane(), fetchBlueArchive(), fetchDedicatedGameCharacters(), fetchFateGrandOrder() (+17 more)

### Community 7 - "UI Icons & Shared Primitives"
Cohesion: 0.11
Nodes (20): react, ChatBubbleIcon(), HelpGuideIcon(), IconProps, PlusInviteIcon(), SealedCardIcon(), SoundToggleIcon(), TrophyRankIcon() (+12 more)

### Community 8 - "Home App & Room Reconnect"
Cohesion: 0.14
Nodes (14): clearActiveRoomCode(), handleJoinRoom(), handleReconnectDiscord(), readActiveRoomCode(), roomTokenStorageKey(), saveActiveRoomCode(), mergeLiveProfileConfig(), PreviewApp() (+6 more)

### Community 9 - "TypeScript Configuration"
Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+10 more)

### Community 10 - "Character Catalog & Custom Pack"
Cohesion: 0.20
Nodes (12): CharacterCatalogClient(), CustomPackModal(), CustomPackModalProps, ChevronLeftIcon(), CrossSealIcon(), FilterSlidersIcon(), SearchGlassIcon(), ShuffleThemeIcon() (+4 more)

### Community 11 - "Fuzzy Guess & Preview Data"
Cohesion: 0.18
Nodes (12): handleSubmitGuess(), BACKGROUND_THEMES, BackgroundTheme, CATEGORIES, CategoryMeta, checkPreviewFuzzyGuess(), editDistance(), HouseSigil (+4 more)

### Community 12 - "Interactive Tutorial Modal"
Cohesion: 0.23
Nodes (10): CalloutItem, DesktopIllustration(), HighlightBox(), HighlightBoxProps, HowToPlayModal(), HowToPlayModalProps, MobileIllustration(), STEPS (+2 more)

### Community 13 - "TCG Identity Cards"
Cohesion: 0.24
Nodes (10): EyeHiddenIcon(), HeartLifeIcon(), PortraitFrameIcon(), BANNER_TYPE_BADGE, CARD_WIDTH, FULL_ART_BACKDROP, RevealedCardProps, RevealedIdentityCard() (+2 more)

### Community 15 - "Root Layout & Typography"
Cohesion: 0.29
Nodes (4): bricolage, metadata, mPlusRounded, viewport

### Community 16 - "AniList Search Route"
Cohesion: 0.67
Nodes (3): AniListCharacterNode, cleanDescription(), GET()

## Knowledge Gaps
- **1 isolated node(s):** `Isekai University - Who is this kids??`
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 173 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **3 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `@neondatabase/serverless` connect `Package Dependencies` to `App Routes & Server APIs`, `Database Scripts & Seeders`?**
  _High betweenness centrality (0.171) - this node is a cross-community bridge._
- **What connects `Isekai University - Who is this kids??` to the rest of the system?**
  _1 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `App Routes & Server APIs` be split into smaller, more focused modules?**
  _Cohesion score 0.0552006552006552 - nodes in this community are weakly interconnected._
- **Why does `main()` connect `Database Scripts & Seeders` to `Package Dependencies`?**
  _High betweenness centrality (0.165) - this node is a cross-community bridge._
- **Should `Admin Panel & User Profiles` be split into smaller, more focused modules?**
  _Cohesion score 0.05185185185185185 - nodes in this community are weakly interconnected._
- **Why does `next` connect `App Routes & Server APIs` to `Admin Panel & User Profiles`, `Bulk Sync & Dedup Engine`, `Live Multiplayer Room UI`, `Package Dependencies`, `UI Icons & Shared Primitives`, `Character Catalog & Custom Pack`, `Root Layout & Typography`, `AniList Search Route`?**
  _High betweenness centrality (0.159) - this node is a cross-community bridge._
- **Should `Database Scripts & Seeders` be split into smaller, more focused modules?**
  _Cohesion score 0.06547619047619048 - nodes in this community are weakly interconnected._