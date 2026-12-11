-- High-Rollers Bowling League — Full Feature Suite Migration
-- Run this in the Supabase SQL Editor after 001_initial_schema.sql and 002_match_proposals.sql.

-- ============================================================================
-- 1. PROFILES: PRIVACY SETTINGS, PINNED ACHIEVEMENTS & ACTIVE STATUS
-- ============================================================================
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS privacy_settings JSONB NOT NULL DEFAULT '{"official_stats":true,"practice_stats":false,"game_history":true,"achievements":true,"leagues":true}'::jsonb,
  ADD COLUMN IF NOT EXISTS pinned_achievements TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;

-- ============================================================================
-- 2. SEASONS (COMPETITIONS): LEAGUES, TOURNAMENTS, SCORING & BONUS RULES
-- ============================================================================
ALTER TABLE public.seasons
  ADD COLUMN IF NOT EXISTS competition_type TEXT NOT NULL DEFAULT 'league',
  ADD COLUMN IF NOT EXISTS tournament_format TEXT,
  ADD COLUMN IF NOT EXISTS points_mode TEXT NOT NULL DEFAULT 'match_total',
  ADD COLUMN IF NOT EXISTS points_config JSONB NOT NULL DEFAULT '{"win":2,"tie":1,"loss":0,"per_game_win":1,"per_game_tie":0.5,"series_bonus":2}'::jsonb,
  ADD COLUMN IF NOT EXISTS bonus_rules JSONB NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE public.seasons
  DROP CONSTRAINT IF EXISTS seasons_competition_type_check;
ALTER TABLE public.seasons
  ADD CONSTRAINT seasons_competition_type_check
  CHECK (competition_type IN ('league', 'tournament'));

ALTER TABLE public.seasons
  DROP CONSTRAINT IF EXISTS seasons_tournament_format_check;
ALTER TABLE public.seasons
  ADD CONSTRAINT seasons_tournament_format_check
  CHECK (tournament_format IS NULL OR tournament_format IN ('knockout', 'shootout', 'shootout_stepladder'));

ALTER TABLE public.seasons
  DROP CONSTRAINT IF EXISTS seasons_points_mode_check;
ALTER TABLE public.seasons
  ADD CONSTRAINT seasons_points_mode_check
  CHECK (points_mode IN ('match_total', 'per_game_series'));

-- ============================================================================
-- 3. MATCHES: CONFIRMATION, BONUS POINTS, BRACKET & HYPE
-- ============================================================================
ALTER TABLE public.matches
  ADD COLUMN IF NOT EXISTS score_status TEXT NOT NULL DEFAULT 'none',
  ADD COLUMN IF NOT EXISTS submitted_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS confirmed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS confirmed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS home_bonus_points NUMERIC(6, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS away_bonus_points NUMERIC(6, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS bonus_awards JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS bracket_round TEXT,
  ADD COLUMN IF NOT EXISTS bracket_slot INT,
  ADD COLUMN IF NOT EXISTS next_match_id UUID REFERENCES public.matches(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS is_hyped BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS hype_label TEXT;

ALTER TABLE public.matches
  DROP CONSTRAINT IF EXISTS matches_score_status_check;
ALTER TABLE public.matches
  ADD CONSTRAINT matches_score_status_check
  CHECK (score_status IN ('none', 'pending_confirmation', 'confirmed', 'disputed'));

-- ============================================================================
-- 4. MATCH TIME PROPOSALS: TURN-BASED STATUS & COUNTER-PROPOSALS
-- ============================================================================
ALTER TABLE public.match_time_proposals
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS counter_to_id UUID REFERENCES public.match_time_proposals(id) ON DELETE SET NULL;

ALTER TABLE public.match_time_proposals
  DROP CONSTRAINT IF EXISTS match_time_proposals_status_check;
ALTER TABLE public.match_time_proposals
  ADD CONSTRAINT match_time_proposals_status_check
  CHECK (status IN ('pending', 'accepted', 'declined', 'countered'));

-- ============================================================================
-- 5. CHALLENGES (IN-PERSON PRACTICE & COMPETITIVE INVITES)
-- ============================================================================
ALTER TABLE public.challenges
  ADD COLUMN IF NOT EXISTS challenge_mode TEXT NOT NULL DEFAULT 'competitive',
  ADD COLUMN IF NOT EXISTS counts_for_handicap BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS score_status TEXT NOT NULL DEFAULT 'none',
  ADD COLUMN IF NOT EXISTS submitted_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS confirmed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS counter_proposed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS counter_alley_name TEXT,
  ADD COLUMN IF NOT EXISTS counter_proposed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS lane_info TEXT,
  ADD COLUMN IF NOT EXISTS notes TEXT;

ALTER TABLE public.challenges
  DROP CONSTRAINT IF EXISTS challenges_challenge_mode_check;
ALTER TABLE public.challenges
  ADD CONSTRAINT challenges_challenge_mode_check
  CHECK (challenge_mode IN ('competitive', 'practice'));

ALTER TABLE public.challenges
  DROP CONSTRAINT IF EXISTS challenges_score_status_check;
ALTER TABLE public.challenges
  ADD CONSTRAINT challenges_score_status_check
  CHECK (score_status IN ('none', 'pending_confirmation', 'confirmed', 'disputed'));

-- ============================================================================
-- 6. GAMES: SPLITS, STREAKS, CLEAN GAME & OFFICIAL VERIFICATION
-- ============================================================================
ALTER TABLE public.games
  ADD COLUMN IF NOT EXISTS splits_converted INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS max_strike_streak INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS is_clean_game BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS is_official BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS verification_status TEXT NOT NULL DEFAULT 'verified';

ALTER TABLE public.games
  DROP CONSTRAINT IF EXISTS games_splits_converted_check;
ALTER TABLE public.games
  ADD CONSTRAINT games_splits_converted_check
  CHECK (splits_converted >= 0);

ALTER TABLE public.games
  DROP CONSTRAINT IF EXISTS games_verification_status_check;
ALTER TABLE public.games
  ADD CONSTRAINT games_verification_status_check
  CHECK (verification_status IN ('verified', 'pending', 'disputed'));

-- Backfill existing tournament games as official
UPDATE public.games
SET is_official = TRUE
WHERE game_type = 'tournament' AND is_official = FALSE;

-- ============================================================================
-- 7. FEED POSTS: RICH SOCIAL TYPES (VIDEO, YOUTUBE, OPEN PLAN, ACHIEVEMENTS, HYPE)
-- ============================================================================
ALTER TABLE public.feed_posts
  ADD COLUMN IF NOT EXISTS video_url TEXT,
  ADD COLUMN IF NOT EXISTS youtube_url TEXT,
  ADD COLUMN IF NOT EXISTS achievement_id TEXT,
  ADD COLUMN IF NOT EXISTS plan_alley TEXT,
  ADD COLUMN IF NOT EXISTS plan_starts_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS plan_spots INT,
  ADD COLUMN IF NOT EXISTS hype_label TEXT;

ALTER TABLE public.feed_posts
  DROP CONSTRAINT IF EXISTS feed_posts_post_type_check;
ALTER TABLE public.feed_posts
  ADD CONSTRAINT feed_posts_post_type_check
  CHECK (
    post_type IN (
      'photo',
      'video',
      'youtube',
      'score_share',
      'match_result',
      'high_game',
      'achievement',
      'open_plan',
      'hype_match',
      'announcement',
      'general'
    )
  );

-- ============================================================================
-- 8. NEW TABLES: REACTIONS, OPEN PLAN RSVPS, CLUB INVITES, CALENDAR EXPORTS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.feed_reactions (
  post_id UUID NOT NULL REFERENCES public.feed_posts(id) ON DELETE CASCADE,
  player_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reaction TEXT NOT NULL CHECK (reaction IN ('strike', 'turkey', 'fire', 'clutch', 'gutter')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (post_id, player_id)
);

CREATE TABLE IF NOT EXISTS public.feed_plan_rsvps (
  post_id UUID NOT NULL REFERENCES public.feed_posts(id) ON DELETE CASCADE,
  player_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (post_id, player_id)
);

CREATE TABLE IF NOT EXISTS public.club_invites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT UNIQUE NOT NULL,
  email TEXT,
  invited_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'revoked')),
  accepted_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.calendar_exports (
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  provider TEXT NOT NULL,
  exported_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, entity_type, entity_id)
);

CREATE INDEX IF NOT EXISTS idx_feed_reactions_post_id ON public.feed_reactions(post_id);
CREATE INDEX IF NOT EXISTS idx_feed_plan_rsvps_post_id ON public.feed_plan_rsvps(post_id);
CREATE INDEX IF NOT EXISTS idx_club_invites_code ON public.club_invites(code);
CREATE INDEX IF NOT EXISTS idx_calendar_exports_user ON public.calendar_exports(user_id);

-- ============================================================================
-- 9. ROW LEVEL SECURITY FOR NEW TABLES
-- ============================================================================
ALTER TABLE public.feed_reactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.feed_plan_rsvps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.club_invites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.calendar_exports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Members read feed reactions" ON public.feed_reactions;
CREATE POLICY "Members read feed reactions"
  ON public.feed_reactions FOR SELECT TO authenticated USING (TRUE);

DROP POLICY IF EXISTS "Members manage own feed reactions" ON public.feed_reactions;
CREATE POLICY "Members manage own feed reactions"
  ON public.feed_reactions FOR ALL TO authenticated
  USING (auth.uid() = player_id) WITH CHECK (auth.uid() = player_id);

DROP POLICY IF EXISTS "Members read feed plan rsvps" ON public.feed_plan_rsvps;
CREATE POLICY "Members read feed plan rsvps"
  ON public.feed_plan_rsvps FOR SELECT TO authenticated USING (TRUE);

DROP POLICY IF EXISTS "Members manage own feed plan rsvps" ON public.feed_plan_rsvps;
CREATE POLICY "Members manage own feed plan rsvps"
  ON public.feed_plan_rsvps FOR ALL TO authenticated
  USING (auth.uid() = player_id) WITH CHECK (auth.uid() = player_id);

DROP POLICY IF EXISTS "Admins manage club invites" ON public.club_invites;
CREATE POLICY "Admins manage club invites"
  ON public.club_invites FOR ALL TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Members read pending invites by code" ON public.club_invites;
CREATE POLICY "Members read pending invites by code"
  ON public.club_invites FOR SELECT TO authenticated
  USING (status = 'pending' OR invited_by = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "Users manage own calendar exports" ON public.calendar_exports;
CREATE POLICY "Users manage own calendar exports"
  ON public.calendar_exports FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- ============================================================================
-- 10. STORAGE BUCKET FOR SHORT BOWLING CLIPS (~25MB)
-- ============================================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('feed-videos', 'feed-videos', TRUE, 26214400)
ON CONFLICT (id) DO UPDATE SET file_size_limit = 26214400;

DROP POLICY IF EXISTS "Public read bowling videos" ON storage.objects;
CREATE POLICY "Public read bowling videos"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'feed-videos');

DROP POLICY IF EXISTS "Authenticated upload bowling videos" ON storage.objects;
CREATE POLICY "Authenticated upload bowling videos"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'feed-videos');
