-- High-Rollers Bowling League — Match Time Proposals, Voting & Collaborative Match Scoring
-- Run this in the Supabase SQL Editor after 001_initial_schema.sql.

-- ============================================================================
-- 1. MATCH TIME PROPOSALS & VOTES
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.match_time_proposals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id UUID NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  proposed_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  proposed_at TIMESTAMPTZ NOT NULL,
  alley_name TEXT NOT NULL DEFAULT 'Metro Lanes',
  lane_info TEXT,
  note TEXT,
  is_confirmed BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.match_time_votes (
  proposal_id UUID NOT NULL REFERENCES public.match_time_proposals(id) ON DELETE CASCADE,
  player_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  vote TEXT NOT NULL CHECK (vote IN ('yes', 'no')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (proposal_id, player_id)
);

CREATE INDEX IF NOT EXISTS idx_match_time_proposals_match_id
  ON public.match_time_proposals(match_id);

CREATE INDEX IF NOT EXISTS idx_match_time_votes_proposal_id
  ON public.match_time_votes(proposal_id);

-- ============================================================================
-- 2. HELPER FUNCTION FOR MATCH PARTICIPANT CHECKS
-- ============================================================================
CREATE OR REPLACE FUNCTION public.is_match_participant(target_match_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.matches m
    JOIN public.season_entries se
      ON se.season_id = m.season_id
     AND se.team_id IN (m.home_team_id, m.away_team_id)
    WHERE m.id = target_match_id
      AND se.player_id = auth.uid()
  );
$$;

-- ============================================================================
-- 3. ROW LEVEL SECURITY POLICIES
-- ============================================================================
ALTER TABLE public.match_time_proposals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.match_time_votes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Members read match time proposals"
  ON public.match_time_proposals FOR SELECT TO authenticated USING (TRUE);

CREATE POLICY "Participants propose match times"
  ON public.match_time_proposals FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = proposed_by
    AND (public.is_match_participant(match_id) OR public.is_admin())
  );

CREATE POLICY "Participants confirm or update match proposals"
  ON public.match_time_proposals FOR UPDATE TO authenticated
  USING (public.is_match_participant(match_id) OR public.is_admin());

CREATE POLICY "Proposers or admins delete match proposals"
  ON public.match_time_proposals FOR DELETE TO authenticated
  USING (auth.uid() = proposed_by OR public.is_admin());

CREATE POLICY "Members read match time votes"
  ON public.match_time_votes FOR SELECT TO authenticated USING (TRUE);

CREATE POLICY "Participants manage own match time votes"
  ON public.match_time_votes FOR ALL TO authenticated
  USING (
    auth.uid() = player_id
    AND EXISTS (
      SELECT 1 FROM public.match_time_proposals p
      WHERE p.id = proposal_id
        AND (public.is_match_participant(p.match_id) OR public.is_admin())
    )
  )
  WITH CHECK (
    auth.uid() = player_id
    AND EXISTS (
      SELECT 1 FROM public.match_time_proposals p
      WHERE p.id = proposal_id
        AND (public.is_match_participant(p.match_id) OR public.is_admin())
    )
  );

-- Allow match participants to log/delete match games for any bowler in the same match
-- (e.g. when scanning a single printed lane scoresheet containing all 4 bowlers).
CREATE POLICY "Match participants insert match games"
  ON public.games FOR INSERT TO authenticated
  WITH CHECK (
    match_id IS NOT NULL
    AND (public.is_match_participant(match_id) OR public.is_admin())
    AND EXISTS (
      SELECT 1
      FROM public.matches m
      JOIN public.season_entries se
        ON se.season_id = m.season_id
       AND se.team_id IN (m.home_team_id, m.away_team_id)
      WHERE m.id = match_id
        AND se.player_id = games.player_id
    )
  );
