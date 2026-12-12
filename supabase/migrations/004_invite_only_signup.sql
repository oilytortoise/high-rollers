-- High-Rollers Bowling League — Invite-Only Signup Enforcement
-- Enforces single-use club invites (or Admin email invites) inside handle_new_user()
-- and tightens RLS on public.club_invites with a safe pre-validation RPC.

-- 1. Partial case-insensitive index for fast pending-code lookups
CREATE INDEX IF NOT EXISTS idx_club_invites_pending_upper_code
  ON public.club_invites (upper(code))
  WHERE status = 'pending';

-- 2. Tighten RLS on public.club_invites so regular members cannot list all pending invite codes
DROP POLICY IF EXISTS "Admins manage club invites" ON public.club_invites;
DROP POLICY IF EXISTS "Members read pending invites by code" ON public.club_invites;
DROP POLICY IF EXISTS "Read own or admin club invites" ON public.club_invites;
DROP POLICY IF EXISTS "Admins insert club invites" ON public.club_invites;
DROP POLICY IF EXISTS "Admins update club invites" ON public.club_invites;
DROP POLICY IF EXISTS "Admins delete club invites" ON public.club_invites;

CREATE POLICY "Read own or admin club invites"
  ON public.club_invites FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR invited_by = (SELECT auth.uid())
    OR accepted_by = (SELECT auth.uid())
  );

CREATE POLICY "Admins insert club invites"
  ON public.club_invites FOR INSERT TO authenticated
  WITH CHECK (public.is_admin());

CREATE POLICY "Admins update club invites"
  ON public.club_invites FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "Admins delete club invites"
  ON public.club_invites FOR DELETE TO authenticated
  USING (public.is_admin());

-- 3. Enforce invite-only user creation in handle_new_user()
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_code TEXT;
  v_invite_id UUID;
BEGIN
  -- Admin-invited users (via service_role inviteUserByEmail or Supabase Dashboard)
  IF NEW.invited_at IS NOT NULL THEN
    INSERT INTO public.profiles (id, email, display_name)
    VALUES (
      NEW.id,
      NEW.email,
      COALESCE(NEW.raw_user_meta_data ->> 'display_name', split_part(NEW.email, '@', 1), 'Bowler')
    )
    ON CONFLICT (id) DO NOTHING;

    UPDATE public.club_invites
    SET status = 'accepted',
        accepted_by = NEW.id
    WHERE status = 'pending'
      AND email IS NOT NULL
      AND lower(trim(email)) = lower(trim(COALESCE(NEW.email, '')));

    RETURN NEW;
  END IF;

  -- Public sign-ups must present a valid pending invite_code
  v_code := upper(trim(COALESCE(NEW.raw_user_meta_data ->> 'invite_code', '')));
  IF v_code = '' THEN
    RAISE EXCEPTION 'An invitation is required to join High-Rollers.'
      USING ERRCODE = 'P0001';
  END IF;

  SELECT id INTO v_invite_id
  FROM public.club_invites
  WHERE upper(code) = v_code
    AND status = 'pending'
    AND (email IS NULL OR lower(trim(email)) = lower(trim(COALESCE(NEW.email, ''))))
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invalid, revoked, or already-used invitation code.'
      USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO public.profiles (id, email, display_name)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data ->> 'display_name', split_part(NEW.email, '@', 1), 'Bowler')
  )
  ON CONFLICT (id) DO NOTHING;

  UPDATE public.club_invites
  SET status = 'accepted',
      accepted_by = NEW.id
  WHERE id = v_invite_id;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

-- 4. Safe pre-validation RPC for signup UI (never exposes invite list or bound emails)
CREATE OR REPLACE FUNCTION public.check_club_invite(p_code TEXT, p_email TEXT DEFAULT NULL)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_code TEXT;
  v_invite RECORD;
BEGIN
  v_code := upper(trim(COALESCE(p_code, '')));
  IF v_code = '' THEN
    RETURN jsonb_build_object(
      'valid', false,
      'reason', 'An invitation code is required to join High-Rollers.'
    );
  END IF;

  SELECT status, email INTO v_invite
  FROM public.club_invites
  WHERE upper(code) = v_code
  LIMIT 1;

  IF NOT FOUND OR v_invite.status <> 'pending' THEN
    RETURN jsonb_build_object(
      'valid', false,
      'reason', 'This invite code is invalid, revoked, or has already been used.'
    );
  END IF;

  IF v_invite.email IS NOT NULL
     AND p_email IS NOT NULL
     AND trim(p_email) <> ''
     AND lower(trim(v_invite.email)) <> lower(trim(p_email)) THEN
    RETURN jsonb_build_object(
      'valid', false,
      'reason', 'This invite was issued for a different email address.'
    );
  END IF;

  RETURN jsonb_build_object(
    'valid', true,
    'email_restricted', (v_invite.email IS NOT NULL)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.check_club_invite(TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.check_club_invite(TEXT, TEXT) TO anon, authenticated;
