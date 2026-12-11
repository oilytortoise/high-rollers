-- High-Rollers Bowling League — Initial Supabase Schema, RLS Policies & Storage Setup
-- Run this in the Supabase SQL Editor or via `supabase db push`.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- 1. PROFILES & SOCIAL FOLLOWS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT,
  display_name TEXT NOT NULL,
  nickname TEXT,
  avatar_url TEXT,
  role TEXT NOT NULL DEFAULT 'player' CHECK (role IN ('player', 'admin')),
  handedness TEXT NOT NULL DEFAULT 'right' CHECK (handedness IN ('right', 'left', 'two_handed')),
  favorite_ball TEXT,
  home_alley TEXT DEFAULT 'Metro Lanes',
  bio TEXT,
  push_subscription JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.follows (
  follower_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  following_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (follower_id, following_id),
  CHECK (follower_id <> following_id)
);

-- Helper to check admin role without triggering RLS recursion on profiles
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin'
  );
$$;

-- Automatically create a profile row when a user signs up
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, display_name)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data ->> 'display_name', split_part(NEW.email, '@', 1), 'Bowler')
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ============================================================================
-- 2. LEAGUE -> SEASONS -> TEAMS -> SEASON ENTRIES
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.leagues (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  description TEXT,
  home_alley TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.seasons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  league_id UUID NOT NULL REFERENCES public.leagues(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  format TEXT NOT NULL CHECK (format IN ('singles', 'doubles')),
  status TEXT NOT NULL DEFAULT 'registration' CHECK (status IN ('registration', 'active', 'completed')),
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  total_rounds INT NOT NULL DEFAULT 10 CHECK (total_rounds > 0),
  current_round INT NOT NULL DEFAULT 1 CHECK (current_round >= 1),
  games_per_match INT NOT NULL DEFAULT 3 CHECK (games_per_match BETWEEN 1 AND 5),
  scoring_mode TEXT NOT NULL DEFAULT 'handicap' CHECK (scoring_mode IN ('scratch', 'handicap')),
  handicap_basis INT NOT NULL DEFAULT 200,
  handicap_percent INT NOT NULL DEFAULT 80 CHECK (handicap_percent BETWEEN 0 AND 100),
  entry_fee_cents INT NOT NULL DEFAULT 0 CHECK (entry_fee_cents >= 0),
  currency TEXT NOT NULL DEFAULT 'NZD',
  prize_pool_notes TEXT,
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.teams (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  season_id UUID NOT NULL REFERENCES public.seasons(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  captain_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  invite_code TEXT NOT NULL,
  is_looking_for_partner BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (season_id, invite_code)
);

CREATE TABLE IF NOT EXISTS public.season_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  season_id UUID NOT NULL REFERENCES public.seasons(id) ON DELETE CASCADE,
  player_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  team_id UUID REFERENCES public.teams(id) ON DELETE SET NULL,
  payment_status TEXT NOT NULL DEFAULT 'unpaid' CHECK (payment_status IN ('unpaid', 'paid', 'waived')),
  paid_at TIMESTAMPTZ,
  payment_note TEXT,
  entered_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (season_id, player_id)
);

-- ============================================================================
-- 3. TOURNAMENT MATCHES, CHALLENGES, GAMES & BOOKINGS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.matches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  season_id UUID NOT NULL REFERENCES public.seasons(id) ON DELETE CASCADE,
  round_number INT NOT NULL CHECK (round_number > 0),
  home_team_id UUID NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  away_team_id UUID NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  scheduled_at TIMESTAMPTZ,
  alley_name TEXT,
  lane_info TEXT,
  status TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'booked', 'in_progress', 'completed')),
  home_points NUMERIC(6, 2) NOT NULL DEFAULT 0,
  away_points NUMERIC(6, 2) NOT NULL DEFAULT 0,
  home_total_pins INT NOT NULL DEFAULT 0,
  away_total_pins INT NOT NULL DEFAULT 0,
  winner_team_id UUID REFERENCES public.teams(id) ON DELETE SET NULL,
  completed_at TIMESTAMPTZ,
  CHECK (home_team_id <> away_team_id)
);

CREATE TABLE IF NOT EXISTS public.challenges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  challenger_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  opponent_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  format TEXT NOT NULL DEFAULT '1v1' CHECK (format IN ('1v1', '2v2', 'casual')),
  games_count INT NOT NULL DEFAULT 3 CHECK (games_count BETWEEN 1 AND 5),
  stakes TEXT,
  proposed_at TIMESTAMPTZ NOT NULL,
  alley_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined', 'completed')),
  challenger_score INT,
  opponent_score INT,
  winner_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.games (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  game_type TEXT NOT NULL CHECK (game_type IN ('practice', 'tournament', 'challenge')),
  season_id UUID REFERENCES public.seasons(id) ON DELETE SET NULL,
  match_id UUID REFERENCES public.matches(id) ON DELETE SET NULL,
  challenge_id UUID REFERENCES public.challenges(id) ON DELETE SET NULL,
  game_number INT NOT NULL DEFAULT 1,
  scratch_score INT NOT NULL CHECK (scratch_score BETWEEN 0 AND 300),
  handicap_applied INT NOT NULL DEFAULT 0 CHECK (handicap_applied >= 0),
  total_score INT NOT NULL CHECK (total_score >= 0),
  strikes INT NOT NULL DEFAULT 0 CHECK (strikes BETWEEN 0 AND 12),
  spares INT NOT NULL DEFAULT 0 CHECK (spares BETWEEN 0 AND 11),
  opens INT NOT NULL DEFAULT 0 CHECK (opens BETWEEN 0 AND 10),
  frames JSONB,
  alley_name TEXT,
  scoresheet_image_url TEXT,
  ocr_parsed BOOLEAN NOT NULL DEFAULT FALSE,
  played_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.bookings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  booking_type TEXT NOT NULL CHECK (booking_type IN ('tournament_match', 'casual')),
  match_id UUID REFERENCES public.matches(id) ON DELETE SET NULL,
  alley_name TEXT NOT NULL,
  lane_number TEXT,
  scheduled_at TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'in_progress', 'completed', 'cancelled')),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.booking_participants (
  booking_id UUID NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
  player_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  rsvp TEXT NOT NULL DEFAULT 'invited' CHECK (rsvp IN ('invited', 'accepted', 'declined')),
  PRIMARY KEY (booking_id, player_id)
);

-- ============================================================================
-- 4. NEWSFEED, ANNOUNCEMENTS, EVENTS & NOTIFICATIONS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.feed_posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  post_type TEXT NOT NULL DEFAULT 'general' CHECK (post_type IN ('photo', 'match_result', 'high_game', 'announcement', 'general')),
  content TEXT NOT NULL,
  image_url TEXT,
  related_match_id UUID REFERENCES public.matches(id) ON DELETE SET NULL,
  related_game_id UUID REFERENCES public.games(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.feed_likes (
  post_id UUID NOT NULL REFERENCES public.feed_posts(id) ON DELETE CASCADE,
  player_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (post_id, player_id)
);

CREATE TABLE IF NOT EXISTS public.feed_comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id UUID NOT NULL REFERENCES public.feed_posts(id) ON DELETE CASCADE,
  author_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.announcements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  season_id UUID REFERENCES public.seasons(id) ON DELETE SET NULL,
  author_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  pinned BOOLEAN NOT NULL DEFAULT FALSE,
  priority TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('normal', 'important')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  season_id UUID REFERENCES public.seasons(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT,
  event_type TEXT NOT NULL DEFAULT 'league_night' CHECK (event_type IN ('league_night', 'finals', 'social', 'practice_session')),
  location TEXT NOT NULL,
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ,
  created_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.event_rsvps (
  event_id UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  player_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'going' CHECK (status IN ('going', 'maybe', 'not_going')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (event_id, player_id)
);

CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  link_to TEXT,
  read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 5. INDEXES FOR FAST QUERIES
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_seasons_league_id ON public.seasons(league_id);
CREATE INDEX IF NOT EXISTS idx_teams_season_id ON public.teams(season_id);
CREATE INDEX IF NOT EXISTS idx_entries_season_player ON public.season_entries(season_id, player_id);
CREATE INDEX IF NOT EXISTS idx_matches_season_round ON public.matches(season_id, round_number);
CREATE INDEX IF NOT EXISTS idx_games_player_played ON public.games(player_id, played_at DESC);
CREATE INDEX IF NOT EXISTS idx_games_match_id ON public.games(match_id);
CREATE INDEX IF NOT EXISTS idx_bookings_scheduled ON public.bookings(scheduled_at);
CREATE INDEX IF NOT EXISTS idx_feed_posts_created ON public.feed_posts(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_user_read ON public.notifications(user_id, read, created_at DESC);

-- ============================================================================
-- 6. ROW LEVEL SECURITY (RLS)
-- ============================================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.follows ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leagues ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.seasons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.season_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.games ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.booking_participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.feed_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.feed_likes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.feed_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_rsvps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

-- Profiles
CREATE POLICY "Authenticated users can read profiles"
  ON public.profiles FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY "Users can update own profile"
  ON public.profiles FOR UPDATE TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (
    auth.uid() = id
    AND (role = (SELECT p.role FROM public.profiles p WHERE p.id = auth.uid()) OR public.is_admin())
  );
CREATE POLICY "Admins can update any profile"
  ON public.profiles FOR UPDATE TO authenticated
  USING (public.is_admin());

-- Follows
CREATE POLICY "Authenticated can read follows"
  ON public.follows FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY "Users manage own follows"
  ON public.follows FOR ALL TO authenticated
  USING (auth.uid() = follower_id) WITH CHECK (auth.uid() = follower_id);

-- Leagues & Seasons (publicly readable to signed-in members, admin-managed)
CREATE POLICY "Members read leagues" ON public.leagues FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY "Admins manage leagues" ON public.leagues FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "Members read seasons" ON public.seasons FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY "Admins manage seasons" ON public.seasons FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Teams (players self-organize within seasons)
CREATE POLICY "Members read teams" ON public.teams FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY "Authenticated create teams" ON public.teams FOR INSERT TO authenticated WITH CHECK (auth.uid() = captain_id);
CREATE POLICY "Captains or admins update teams" ON public.teams FOR UPDATE TO authenticated USING (auth.uid() = captain_id OR public.is_admin());
CREATE POLICY "Captains or admins delete teams" ON public.teams FOR DELETE TO authenticated USING (auth.uid() = captain_id OR public.is_admin());

-- Season entries
CREATE POLICY "Members read entries" ON public.season_entries FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY "Players enter seasons" ON public.season_entries FOR INSERT TO authenticated WITH CHECK (auth.uid() = player_id AND payment_status = 'unpaid');
CREATE POLICY "Players update own team assignment" ON public.season_entries FOR UPDATE TO authenticated
  USING (auth.uid() = player_id)
  WITH CHECK (
    auth.uid() = player_id
    AND payment_status = (SELECT se.payment_status FROM public.season_entries se WHERE se.id = season_entries.id)
  );
CREATE POLICY "Admins manage all entries" ON public.season_entries FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Matches
CREATE POLICY "Members read matches" ON public.matches FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY "Admins manage matches" ON public.matches FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "Participants update match scores/status" ON public.matches FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.season_entries se
      WHERE se.player_id = auth.uid() AND se.team_id IN (matches.home_team_id, matches.away_team_id)
    )
  );

-- Challenges
CREATE POLICY "Members read challenges" ON public.challenges FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY "Players create challenges" ON public.challenges FOR INSERT TO authenticated WITH CHECK (auth.uid() = challenger_id);
CREATE POLICY "Challenge participants update" ON public.challenges FOR UPDATE TO authenticated
  USING (auth.uid() = challenger_id OR auth.uid() = opponent_id OR opponent_id IS NULL OR public.is_admin());

-- Games
CREATE POLICY "Members read games" ON public.games FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY "Players insert own games" ON public.games FOR INSERT TO authenticated WITH CHECK (auth.uid() = player_id OR public.is_admin());
CREATE POLICY "Players update own games" ON public.games FOR UPDATE TO authenticated USING (auth.uid() = player_id OR public.is_admin());
CREATE POLICY "Players delete own games" ON public.games FOR DELETE TO authenticated USING (auth.uid() = player_id OR public.is_admin());

-- Bookings
CREATE POLICY "Members read bookings" ON public.bookings FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY "Players create bookings" ON public.bookings FOR INSERT TO authenticated WITH CHECK (auth.uid() = created_by);
CREATE POLICY "Creators or participants update bookings" ON public.bookings FOR UPDATE TO authenticated
  USING (
    auth.uid() = created_by
    OR public.is_admin()
    OR EXISTS (SELECT 1 FROM public.booking_participants bp WHERE bp.booking_id = bookings.id AND bp.player_id = auth.uid())
  );

CREATE POLICY "Members read booking participants" ON public.booking_participants FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY "Creators invite participants" ON public.booking_participants FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = player_id
    OR EXISTS (SELECT 1 FROM public.bookings b WHERE b.id = booking_id AND b.created_by = auth.uid())
  );
CREATE POLICY "Participants update own RSVP" ON public.booking_participants FOR UPDATE TO authenticated USING (auth.uid() = player_id);

-- Feed
CREATE POLICY "Members read feed" ON public.feed_posts FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY "Members post to feed" ON public.feed_posts FOR INSERT TO authenticated WITH CHECK (auth.uid() = author_id);
CREATE POLICY "Authors or admins delete posts" ON public.feed_posts FOR DELETE TO authenticated USING (auth.uid() = author_id OR public.is_admin());

CREATE POLICY "Members read likes" ON public.feed_likes FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY "Members toggle own likes" ON public.feed_likes FOR ALL TO authenticated USING (auth.uid() = player_id) WITH CHECK (auth.uid() = player_id);

CREATE POLICY "Members read comments" ON public.feed_comments FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY "Members add comments" ON public.feed_comments FOR INSERT TO authenticated WITH CHECK (auth.uid() = author_id);
CREATE POLICY "Authors or admins delete comments" ON public.feed_comments FOR DELETE TO authenticated USING (auth.uid() = author_id OR public.is_admin());

-- Announcements & Events
CREATE POLICY "Members read announcements" ON public.announcements FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY "Admins manage announcements" ON public.announcements FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "Members read events" ON public.events FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY "Admins manage events" ON public.events FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "Members read RSVPs" ON public.event_rsvps FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY "Members manage own RSVPs" ON public.event_rsvps FOR ALL TO authenticated USING (auth.uid() = player_id) WITH CHECK (auth.uid() = player_id);

-- Notifications
CREATE POLICY "Users read own notifications" ON public.notifications FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users update own notifications" ON public.notifications FOR UPDATE TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Authenticated create notifications" ON public.notifications FOR INSERT TO authenticated WITH CHECK (TRUE);

-- ============================================================================
-- 7. STORAGE BUCKETS & SEED LEAGUE
-- ============================================================================
INSERT INTO storage.buckets (id, name, public)
VALUES
  ('scoresheets', 'scoresheets', TRUE),
  ('feed-photos', 'feed-photos', TRUE),
  ('avatars', 'avatars', TRUE)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Public read bowling media"
  ON storage.objects FOR SELECT
  USING (bucket_id IN ('scoresheets', 'feed-photos', 'avatars'));

CREATE POLICY "Authenticated upload bowling media"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id IN ('scoresheets', 'feed-photos', 'avatars'));

INSERT INTO public.leagues (name, slug, description, home_alley)
VALUES (
  'High-Rollers Bowling League',
  'high-rollers',
  'Friendly ten-pin bowling league featuring Singles and Doubles seasons, match bookings, and live performance tracking.',
  'Metro Lanes'
)
ON CONFLICT (slug) DO NOTHING;
