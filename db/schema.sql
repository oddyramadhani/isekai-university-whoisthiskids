-- Isekai University - Who is this kids??
-- PostgreSQL Schema for Neon.tech Serverless

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  discord_id TEXT UNIQUE,
  username_slug TEXT UNIQUE NOT NULL,
  nickname TEXT NOT NULL,
  sigil_id TEXT NOT NULL DEFAULT 'torii',
  role TEXT NOT NULL DEFAULT 'USER' CHECK (role IN ('USER', 'SUPER_ADMIN')),
  granted_title TEXT, -- Writable ONLY by SUPER_ADMIN via protected admin route
  profile_config JSONB NOT NULL DEFAULT '{}'::jsonb,
  wins INTEGER NOT NULL DEFAULT 0,
  points INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS characters (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  aliases TEXT[] NOT NULL DEFAULT '{}',
  origin TEXT NOT NULL,
  media_type TEXT NOT NULL CHECK (media_type IN ('Anime', 'Game', 'Meme', 'Streamer')),
  category TEXT NOT NULL CHECK (category IN ('game-anime', 'vtuber', 'meme-anime', 'anime-japan')),
  category_label TEXT NOT NULL,
  kanji_mark TEXT NOT NULL DEFAULT '星',
  traits TEXT[] NOT NULL DEFAULT '{}',
  fact_sheet TEXT NOT NULL DEFAULT '',
  crest_tone TEXT NOT NULL DEFAULT '#F0C457',
  rating INTEGER NOT NULL DEFAULT 80,
  image_url TEXT,
  source TEXT NOT NULL DEFAULT 'curated',
  external_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_characters_rating ON characters (rating DESC);
CREATE INDEX IF NOT EXISTS idx_characters_origin ON characters (LOWER(origin));
CREATE INDEX IF NOT EXISTS idx_characters_category ON characters (category);
CREATE INDEX IF NOT EXISTS idx_characters_rating_name_id ON characters (rating DESC, name ASC, id ASC);
CREATE INDEX IF NOT EXISTS idx_characters_category_rating ON characters (category, rating DESC);
CREATE INDEX IF NOT EXISTS idx_characters_bare_name ON characters (LOWER(REGEXP_REPLACE(name, '\s+\([^)]+\)$', '')));
CREATE INDEX IF NOT EXISTS idx_characters_with_image_id ON characters (id) WHERE image_url IS NOT NULL;

-- Trigram indexes accelerate ILIKE search across 25k+ character catalogs on Neon
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX IF NOT EXISTS idx_characters_name_trgm ON characters USING gin (name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_characters_origin_trgm ON characters USING gin (origin gin_trgm_ops);

CREATE TABLE IF NOT EXISTS rooms (
  code TEXT PRIMARY KEY,
  status TEXT NOT NULL DEFAULT 'LOBBY' CHECK (status IN ('LOBBY', 'ASSIGNING', 'PLAYING', 'FINISHED')),
  host_player_id TEXT NOT NULL,
  state_version INTEGER NOT NULL DEFAULT 1,
  settings JSONB NOT NULL DEFAULT '{}'::jsonb,
  active_turn_player_id TEXT,
  turn_started_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS room_players (
  id TEXT PRIMARY KEY,
  room_code TEXT NOT NULL REFERENCES rooms(code) ON DELETE CASCADE,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  nickname TEXT NOT NULL,
  sigil_id TEXT NOT NULL DEFAULT 'torii',
  session_token_hash TEXT NOT NULL,
  lives_remaining INTEGER NOT NULL DEFAULT 3,
  is_ready BOOLEAN NOT NULL DEFAULT FALSE,
  has_assigned BOOLEAN NOT NULL DEFAULT FALSE,
  finished_rank INTEGER,
  kicked_at TIMESTAMPTZ,
  last_seen_at TIMESTAMPTZ,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_room_players_room ON room_players (room_code);

-- Server-only secret assignments (never returned directly for target_player_id during PLAYING)
CREATE TABLE IF NOT EXISTS room_assignments (
  id TEXT PRIMARY KEY,
  room_code TEXT NOT NULL REFERENCES rooms(code) ON DELETE CASCADE,
  assigner_player_id TEXT NOT NULL REFERENCES room_players(id) ON DELETE CASCADE,
  target_player_id TEXT NOT NULL REFERENCES room_players(id) ON DELETE CASCADE,
  character_id TEXT NOT NULL REFERENCES characters(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (room_code, target_player_id)
);

CREATE TABLE IF NOT EXISTS room_messages (
  id TEXT PRIMARY KEY,
  room_code TEXT NOT NULL REFERENCES rooms(code) ON DELETE CASCADE,
  sender_player_id TEXT NOT NULL REFERENCES room_players(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('question', 'guess', 'system', 'chat')),
  body TEXT NOT NULL,
  votes JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_room_messages_room ON room_messages (room_code, created_at);
CREATE INDEX IF NOT EXISTS idx_room_messages_room_updated ON room_messages (room_code, updated_at);

CREATE TABLE IF NOT EXISTS character_stats (
  character_id TEXT PRIMARY KEY,
  attempts INT NOT NULL DEFAULT 0,
  solves INT NOT NULL DEFAULT 0,
  forfeits INT NOT NULL DEFAULT 0,
  total_solve_sec INT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS tournaments (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'OPEN',
  max_players INT NOT NULL DEFAULT 8,
  round_themes JSONB NOT NULL DEFAULT '[]'::jsonb,
  participants JSONB NOT NULL DEFAULT '[]'::jsonb,
  bracket JSONB NOT NULL DEFAULT '[]'::jsonb,
  champion_user_id TEXT,
  champion_title TEXT NOT NULL DEFAULT 'Grand Champion',
  champion_title_color TEXT,
  champion_badge JSONB,
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
