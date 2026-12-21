import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { createInitialDemoState } from '@/lib/demoData';
import { extractMentionedProfiles } from '@/lib/mentions';
import {
  DEFAULT_BONUS_RULES,
  DEFAULT_POINTS_CONFIG,
  advanceKnockoutWinner,
  analyzeFrames,
  computePlayerStats,
  computeShootoutLeaderboard,
  generateKnockoutBracket,
  generateRoundRobinMatches,
  generateStepladderMatches,
  recalculateMatchFromGames,
} from '@/lib/bowling';
import type {
  Announcement,
  AppNotification,
  AppState,
  BonusAward,
  BonusRule,
  Booking,
  BookingStatus,
  BookingType,
  CalendarExport,
  Challenge,
  ChallengeFormat,
  ChallengeMode,
  ClubInvite,
  CompetitionType,
  EventRsvpStatus,
  EventType,
  FeedPost,
  FeedPostType,
  FrameInput,
  Game,
  GameType,
  LeagueEvent,
  Match,
  MatchTimeProposal,
  PaymentStatus,
  PointsConfig,
  PointsMode,
  PrivacySettings,
  Profile,
  ProposalVoteValue,
  ReactionType,
  RsvpStatus,
  ScoringMode,
  Season,
  SeasonFormat,
  SeasonStatus,
  TournamentFormat,
} from '@/types/database';

const DEMO_STORAGE_KEY = 'high_rollers_demo_v5';
const DEMO_USER_KEY = 'high_rollers_demo_user_v1';

function uid(prefix: string): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function makeInviteCode(len = 4): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < len; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

async function extractEdgeFunctionError(
  error: unknown,
  fallback = 'Edge Function request failed.',
): Promise<string> {
  const errObj = error as { message?: string; context?: Response } | null;
  const ctx = errObj?.context;
  if (ctx && typeof ctx.clone === 'function') {
    try {
      const body = (await ctx.clone().json()) as { error?: string; message?: string } | null;
      if (body?.error) return body.error;
      if (body?.message) return body.message;
    } catch {
      // Fall through to default error message
    }
  }
  return errObj?.message || fallback;
}

function makeClubInviteCode(len = 10): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const bytes = new Uint8Array(len);
    crypto.getRandomValues(bytes);
    for (let i = 0; i < len; i++) {
      out += chars[bytes[i] % chars.length];
    }
  } else {
    for (let i = 0; i < len; i++) {
      out += chars[Math.floor(Math.random() * chars.length)];
    }
  }
  return `HR-${out}`;
}

export interface LogGameInput {
  player_id?: string;
  game_type: GameType;
  season_id?: string | null;
  match_id?: string | null;
  challenge_id?: string | null;
  game_number?: number;
  scratch_score: number;
  strikes: number;
  spares: number;
  opens: number;
  splits_converted?: number;
  max_strike_streak?: number;
  is_clean_game?: boolean;
  frames?: FrameInput[] | null;
  alley_name?: string;
  scoresheet_image_url?: string | null;
  ocr_parsed?: boolean;
  played_at?: string;
  notes?: string;
  shareToFeed?: boolean;
  markMatchCompleted?: boolean;
  manualBonusAwards?: BonusAward[];
}

export interface BookGameInput {
  title: string;
  booking_type: BookingType;
  match_id?: string | null;
  alley_name: string;
  lane_number?: string;
  scheduled_at: string;
  participantIds: string[];
  notes?: string;
}

export interface CreateSeasonInput {
  name: string;
  format: SeasonFormat;
  competition_type?: CompetitionType;
  tournament_format?: TournamentFormat | null;
  start_date: string;
  end_date: string;
  total_rounds: number;
  games_per_match: number;
  scoring_mode: ScoringMode;
  handicap_basis: number;
  handicap_percent: number;
  points_mode?: PointsMode;
  points_config?: PointsConfig;
  bonus_rules?: BonusRule[];
  entry_fee_cents: number;
  currency: string;
  prize_pool_notes?: string;
  description?: string;
}

export interface CreateFeedPostInput {
  post_type: FeedPostType;
  content: string;
  image_url?: string | null;
  video_url?: string | null;
  youtube_url?: string | null;
  achievement_id?: string | null;
  plan_alley?: string | null;
  plan_starts_at?: string | null;
  plan_spots?: number | null;
  hype_label?: string | null;
  related_match_id?: string | null;
  related_game_id?: string | null;
}

export interface AppDataContextValue {
  state: AppState;
  currentUser: Profile | null;
  isDemoMode: boolean;
  loading: boolean;
  authError: string | null;
  clearAuthError: () => void;
  needsPasswordSetup: boolean;
  completePasswordSetup: (password: string) => Promise<void>;
  switchDemoUser: (userId: string) => void;
  resetDemoData: () => void;
  checkClubInvite: (code: string, email?: string) => Promise<{ valid: boolean; reason?: string }>;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (
    email: string,
    password: string,
    displayName: string,
    inviteCode: string,
  ) => Promise<{ needsEmailConfirmation: boolean }>;
  signOut: () => Promise<void>;
  getProfile: (id?: string | null) => Profile | undefined;
  logGame: (input: LogGameInput) => Promise<Game>;
  enterSeason: (seasonId: string) => Promise<void>;
  createTeam: (seasonId: string, name: string, isLookingForPartner: boolean) => Promise<void>;
  joinTeam: (seasonId: string, teamIdOrInviteCode: string) => Promise<{ ok: boolean; error?: string }>;
  toggleLookingForPartner: (teamId: string) => Promise<void>;
  bookGame: (input: BookGameInput) => Promise<Booking>;
  updateBookingStatus: (bookingId: string, status: BookingStatus) => Promise<void>;
  respondBooking: (bookingId: string, rsvp: RsvpStatus) => Promise<void>;
  // Match scheduling proposals (turn-based propose / accept / decline / counter-propose + doubles votes)
  proposeMatchTime: (input: {
    matchId: string;
    proposedAt: string;
    alleyName: string;
    laneInfo?: string;
    note?: string;
    counterToId?: string | null;
  }) => Promise<void>;
  voteMatchProposal: (proposalId: string, vote: ProposalVoteValue) => Promise<void>;
  confirmMatchProposal: (proposalId: string) => Promise<void>;
  declineMatchProposal: (proposalId: string) => Promise<void>;
  // Match score confirmation / dispute
  confirmMatchScores: (matchId: string) => Promise<void>;
  disputeMatchScores: (matchId: string, reason?: string) => Promise<void>;
  // In-person Competitive & Practice invites (challenges)
  createChallenge: (input: {
    opponent_id: string | null;
    format: ChallengeFormat;
    challenge_mode?: ChallengeMode;
    games_count: number;
    stakes?: string;
    proposed_at: string;
    alley_name: string;
    lane_info?: string;
    notes?: string;
  }) => Promise<void>;
  respondChallenge: (challengeId: string, accept: boolean) => Promise<void>;
  counterChallenge: (challengeId: string, proposedAt: string, alleyName: string) => Promise<void>;
  completeChallenge: (
    challengeId: string,
    challengerScore: number,
    opponentScore: number,
  ) => Promise<void>;
  confirmChallengeScores: (challengeId: string) => Promise<void>;
  disputeChallengeScores: (challengeId: string) => Promise<void>;
  // Calendar sync tracking
  markCalendarAdded: (
    entityType: CalendarExport['entity_type'],
    entityId: string,
    provider: CalendarExport['provider'],
  ) => Promise<void>;
  isCalendarAdded: (entityType: CalendarExport['entity_type'], entityId: string) => boolean;
  // Social feed
  createFeedPost: (input: CreateFeedPostInput) => Promise<void>;
  toggleLike: (postId: string) => Promise<void>;
  setFeedReaction: (postId: string, reaction: ReactionType) => Promise<void>;
  togglePlanRsvp: (postId: string) => Promise<void>;
  addComment: (postId: string, content: string) => Promise<void>;
  toggleFollow: (targetUserId: string) => Promise<void>;
  rsvpEvent: (eventId: string, status: EventRsvpStatus) => Promise<void>;
  markNotificationRead: (notificationId: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  // Profile & Privacy
  updateProfile: (patch: Partial<Profile>) => Promise<void>;
  updatePrivacySettings: (privacy: PrivacySettings) => Promise<void>;
  updatePinnedAchievements: (achievementIds: string[]) => Promise<void>;
  // Admin actions
  createSeason: (input: CreateSeasonInput) => Promise<Season>;
  updateSeason: (seasonId: string, patch: Partial<Season>) => Promise<void>;
  generateSeasonSchedule: (seasonId: string) => Promise<{ createdCount: number; error?: string }>;
  generateStepladder: (seasonId: string) => Promise<{ createdCount: number; error?: string }>;
  updateMatchPairing: (
    matchId: string,
    homeTeamId: string,
    awayTeamId: string,
  ) => Promise<void>;
  hypeMatchToFeed: (matchId: string, label?: string) => Promise<void>;
  adminOverrideMatchScore: (
    matchId: string,
    homePins: number,
    awayPins: number,
    homePoints: number,
    awayPoints: number,
  ) => Promise<void>;
  updateEntryPayment: (
    entryId: string,
    paymentStatus: PaymentStatus,
    note?: string,
  ) => Promise<void>;
  toggleAdminRole: (profileId: string) => Promise<void>;
  createClubInvite: (email?: string) => Promise<ClubInvite>;
  revokeClubInvite: (inviteId: string) => Promise<void>;
  inviteUserByEmail: (email: string, displayName?: string) => Promise<{ ok: boolean; error?: string }>;
  deleteUser: (userId: string) => Promise<{ ok: boolean; error?: string }>;
  createAnnouncement: (input: {
    season_id?: string | null;
    title: string;
    body: string;
    pinned: boolean;
    priority: 'normal' | 'important';
  }) => Promise<void>;
  deleteAnnouncement: (announcementId: string) => Promise<void>;
  createEvent: (input: {
    season_id?: string | null;
    title: string;
    description?: string;
    event_type: EventType;
    location: string;
    starts_at: string;
    ends_at?: string;
  }) => Promise<void>;
  deleteEvent: (eventId: string) => Promise<void>;
  adminAddPlayerToSeason: (seasonId: string, playerId: string) => Promise<void>;
  removeSeasonEntry: (entryId: string) => Promise<void>;
  uploadMediaFile: (
    bucket: 'scoresheets' | 'feed-photos' | 'avatars' | 'feed-videos',
    file: File,
  ) => Promise<string>;
}

const AppDataContext = createContext<AppDataContextValue | null>(null);

function loadDemoState(): AppState {
  try {
    const raw = localStorage.getItem(DEMO_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AppState>;
      const fallback = createInitialDemoState();
      return {
        ...fallback,
        ...parsed,
        matchTimeProposals: parsed.matchTimeProposals ?? fallback.matchTimeProposals,
        matchTimeVotes: parsed.matchTimeVotes ?? fallback.matchTimeVotes,
        feedReactions: parsed.feedReactions ?? fallback.feedReactions,
        feedPlanRsvps: parsed.feedPlanRsvps ?? fallback.feedPlanRsvps,
        clubInvites: parsed.clubInvites ?? fallback.clubInvites,
        calendarExports: parsed.calendarExports ?? fallback.calendarExports,
      };
    }
  } catch {
    // Fallback
  }
  return createInitialDemoState();
}

function maybeBrowserNotify(title: string, body: string) {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission === 'granted') {
    try {
      new Notification(title, { body });
    } catch {
      // Ignore browser notification constraints
    }
  }
}

export const AppDataProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const isDemoMode = !isSupabaseConfigured;
  const [state, setState] = useState<AppState>(() => loadDemoState());
  const [demoUserId, setDemoUserId] = useState<string>(() => {
    try {
      return localStorage.getItem(DEMO_USER_KEY) || 'u-alex';
    } catch {
      return 'u-alex';
    }
  });
  const [authUserId, setAuthUserId] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(!isDemoMode);
  const [authError, setAuthError] = useState<string | null>(null);
  const [needsPasswordSetup, setNeedsPasswordSetup] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return /type=(invite|recovery)/.test(window.location.hash);
  });

  useEffect(() => {
    if (!isDemoMode) return;
    try {
      localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore localStorage quota exceeded (e.g. uploaded media)
    }
  }, [isDemoMode, state]);

  useEffect(() => {
    if (!isDemoMode) return;
    try {
      localStorage.setItem(DEMO_USER_KEY, demoUserId);
    } catch {
      // Ignore
    }
  }, [isDemoMode, demoUserId]);

  const fetchSupabaseState = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    try {
      const [
        leaguesRes,
        profilesRes,
        followsRes,
        seasonsRes,
        teamsRes,
        entriesRes,
        matchesRes,
        proposalsRes,
        votesRes,
        challengesRes,
        gamesRes,
        bookingsRes,
        bpRes,
        postsRes,
        likesRes,
        reactionsRes,
        planRsvpsRes,
        commentsRes,
        annRes,
        eventsRes,
        rsvpsRes,
        notifRes,
        invitesRes,
        calExportsRes,
      ] = await Promise.all([
        supabase.from('leagues').select('*').limit(1),
        supabase.from('profiles').select('*').order('display_name'),
        supabase.from('follows').select('*'),
        supabase.from('seasons').select('*').order('start_date', { ascending: false }),
        supabase.from('teams').select('*').order('created_at'),
        supabase.from('season_entries').select('*'),
        supabase.from('matches').select('*').order('round_number'),
        supabase.from('match_time_proposals').select('*').order('created_at', { ascending: false }),
        supabase.from('match_time_votes').select('*'),
        supabase.from('challenges').select('*').order('created_at', { ascending: false }),
        supabase.from('games').select('*').order('played_at', { ascending: false }),
        supabase.from('bookings').select('*').order('scheduled_at'),
        supabase.from('booking_participants').select('*'),
        supabase.from('feed_posts').select('*').order('created_at', { ascending: false }),
        supabase.from('feed_likes').select('*'),
        supabase.from('feed_reactions').select('*'),
        supabase.from('feed_plan_rsvps').select('*'),
        supabase.from('feed_comments').select('*').order('created_at'),
        supabase.from('announcements').select('*').order('created_at', { ascending: false }),
        supabase.from('events').select('*').order('starts_at'),
        supabase.from('event_rsvps').select('*'),
        supabase.from('notifications').select('*').order('created_at', { ascending: false }),
        supabase.from('club_invites').select('*').order('created_at', { ascending: false }),
        supabase.from('calendar_exports').select('*'),
      ]);

      const fallback = createInitialDemoState();
      setState({
        league: leaguesRes.data?.[0] ?? fallback.league,
        profiles: profilesRes.data ?? [],
        follows: followsRes.data ?? [],
        seasons: seasonsRes.data ?? [],
        teams: teamsRes.data ?? [],
        seasonEntries: entriesRes.data ?? [],
        matches: matchesRes.data ?? [],
        matchTimeProposals: proposalsRes.data ?? [],
        matchTimeVotes: votesRes.data ?? [],
        challenges: challengesRes.data ?? [],
        games: gamesRes.data ?? [],
        bookings: bookingsRes.data ?? [],
        bookingParticipants: bpRes.data ?? [],
        feedPosts: postsRes.data ?? [],
        feedLikes: likesRes.data ?? [],
        feedReactions: reactionsRes.data ?? [],
        feedPlanRsvps: planRsvpsRes.data ?? [],
        feedComments: commentsRes.data ?? [],
        announcements: annRes.data ?? [],
        events: eventsRes.data ?? [],
        eventRsvps: rsvpsRes.data ?? [],
        notifications: notifRes.data ?? [],
        clubInvites: invitesRes.data ?? [],
        calendarExports: calExportsRes.data ?? [],
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isDemoMode || !supabase) return;

    supabase.auth.getSession().then(({ data }) => {
      const uidVal = data.session?.user?.id ?? null;
      setAuthUserId(uidVal);
      if (uidVal) {
        fetchSupabaseState();
      } else {
        setLoading(false);
      }
    });

    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') {
        setNeedsPasswordSetup(true);
      } else if (event === 'SIGNED_OUT') {
        setNeedsPasswordSetup(false);
      }
      const uidVal = session?.user?.id ?? null;
      setAuthUserId(uidVal);
      if (uidVal) {
        fetchSupabaseState();
      } else {
        setLoading(false);
      }
    });

    return () => sub.subscription.unsubscribe();
  }, [isDemoMode, fetchSupabaseState]);

  const currentUser = useMemo(() => {
    if (isDemoMode) {
      return state.profiles.find((p) => p.id === demoUserId) ?? state.profiles[0] ?? null;
    }
    if (!authUserId) return null;
    return state.profiles.find((p) => p.id === authUserId) ?? null;
  }, [isDemoMode, state.profiles, demoUserId, authUserId]);

  const getProfile = useCallback(
    (id?: string | null) => {
      if (!id) return undefined;
      return state.profiles.find((p) => p.id === id);
    },
    [state.profiles],
  );

  const switchDemoUser = useCallback((userId: string) => {
    setDemoUserId(userId);
  }, []);

  const resetDemoData = useCallback(() => {
    const fresh = createInitialDemoState();
    setState(fresh);
    setDemoUserId('u-alex');
    try {
      localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(fresh));
      localStorage.setItem(DEMO_USER_KEY, 'u-alex');
    } catch {
      // Ignore
    }
  }, []);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  const checkClubInvite = useCallback(
    async (code: string, email?: string): Promise<{ valid: boolean; reason?: string }> => {
      const normalized = code.trim().toUpperCase();
      if (!normalized) {
        return { valid: false, reason: 'An invitation code is required to join High-Rollers.' };
      }

      if (isDemoMode || !supabase) {
        const match = state.clubInvites.find(
          (inv) => inv.status === 'pending' && inv.code.toUpperCase() === normalized,
        );
        if (!match) {
          return { valid: false, reason: 'This invite code is invalid, revoked, or has already been used.' };
        }
        if (match.email && email?.trim() && match.email.trim().toLowerCase() !== email.trim().toLowerCase()) {
          return { valid: false, reason: 'This invite was issued for a different email address.' };
        }
        return { valid: true };
      }

      const { data, error } = await supabase.rpc('check_club_invite', {
        p_code: normalized,
        p_email: email?.trim() || null,
      });

      if (error) {
        return { valid: false, reason: error.message };
      }
      const parsed = data as { valid?: boolean; reason?: string } | null;
      return {
        valid: Boolean(parsed?.valid),
        reason: parsed?.reason,
      };
    },
    [isDemoMode, state.clubInvites],
  );

  const signIn = useCallback(async (email: string, password: string) => {
    if (!supabase) return;
    setAuthError(null);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      setAuthError(error.message);
      throw error;
    }
  }, []);

  const signUp = useCallback(
    async (email: string, password: string, displayName: string, inviteCode: string) => {
      if (!supabase) return { needsEmailConfirmation: false };
      setAuthError(null);
      const normalizedCode = inviteCode.trim().toUpperCase();
      if (!normalizedCode) {
        const msg = 'An invitation code is required to join High-Rollers.';
        setAuthError(msg);
        throw new Error(msg);
      }

      const check = await checkClubInvite(normalizedCode, email);
      if (!check.valid) {
        const msg = check.reason || 'This invite code is invalid, revoked, or has already been used.';
        setAuthError(msg);
        throw new Error(msg);
      }

      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            display_name: displayName,
            invite_code: normalizedCode,
          },
          emailRedirectTo: window.location.origin,
        },
      });
      if (error) {
        const friendly = error.message.includes('Database error saving new user')
          ? 'This invite code is invalid, revoked, or has already been used. Ask a club admin for a fresh invite.'
          : error.message;
        setAuthError(friendly);
        throw error;
      }
      return { needsEmailConfirmation: Boolean(data.user && !data.session) };
    },
    [checkClubInvite],
  );

  const completePasswordSetup = useCallback(async (password: string) => {
    if (!supabase) return;
    setAuthError(null);
    const { error } = await supabase.auth.updateUser({ password });
    if (error) {
      setAuthError(error.message);
      throw error;
    }
    setNeedsPasswordSetup(false);
    if (typeof window !== 'undefined' && window.location.hash) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  }, []);

  const signOut = useCallback(async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    setAuthUserId(null);
  }, []);

  const uploadMediaFile = useCallback(
    async (
      bucket: 'scoresheets' | 'feed-photos' | 'avatars' | 'feed-videos',
      file: File,
    ): Promise<string> => {
      if (bucket === 'feed-videos' && file.size > 25 * 1024 * 1024) {
        throw new Error('Video clip must be 25 MB or smaller.');
      }
      if (isDemoMode || !supabase) {
        if (bucket === 'feed-videos') {
          return URL.createObjectURL(file);
        }
        return new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = () => reject(new Error('Failed to read media file.'));
          reader.readAsDataURL(file);
        });
      }

      const ext = file.name.split('.').pop() || (bucket === 'feed-videos' ? 'mp4' : 'jpg');
      const path = `${currentUser?.id || 'anon'}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`;
      const { error } = await supabase.storage.from(bucket).upload(path, file, { upsert: true });
      if (error) throw error;
      const { data } = supabase.storage.from(bucket).getPublicUrl(path);
      return data.publicUrl;
    },
    [isDemoMode, currentUser?.id],
  );

  const pushNotifications = useCallback(
    async (items: AppNotification[]) => {
      if (items.length === 0) return;
      if (!isDemoMode && supabase) {
        await supabase.from('notifications').insert(
          items.map((n) => ({
            user_id: n.user_id,
            type: n.type,
            title: n.title,
            body: n.body,
            link_to: n.link_to,
            read: false,
          })),
        );
      }
      setState((prev) => ({
        ...prev,
        notifications: [...items, ...prev.notifications],
      }));
    },
    [isDemoMode],
  );

  const logGame = useCallback(
    async (input: LogGameInput): Promise<Game> => {
      if (!currentUser) throw new Error('Not signed in');
      const targetPlayerId = input.player_id || currentUser.id;
      const targetMatch = input.match_id
        ? state.matches.find((m) => m.id === input.match_id) ?? null
        : null;
      const seasonId = input.season_id ?? targetMatch?.season_id ?? null;
      const season = seasonId ? state.seasons.find((s) => s.id === seasonId) ?? null : null;

      const stats = computePlayerStats(targetPlayerId, state.games, season, state.challenges);
      const handicap_applied =
        input.game_type === 'tournament' && season ? stats.currentHandicap : 0;

      const frameAnalysis = input.frames && input.frames.length > 0 ? analyzeFrames(input.frames) : null;
      const maxStrikeStreak = input.max_strike_streak ?? frameAnalysis?.maxStrikeStreak ?? 0;
      const isCleanGame = input.is_clean_game ?? frameAnalysis?.isCleanGame ?? false;

      const targetChallenge = input.challenge_id
        ? state.challenges.find((c) => c.id === input.challenge_id) ?? null
        : null;

      const isOfficial =
        input.game_type === 'tournament' ||
        (input.game_type === 'challenge' &&
          (targetChallenge?.challenge_mode ?? 'competitive') === 'competitive');

      const verificationStatus: Game['verification_status'] =
        input.game_type === 'tournament' && input.markMatchCompleted
          ? 'verified'
          : input.game_type === 'challenge' && isOfficial
            ? 'pending'
            : 'verified';

      const playedAt = input.played_at || new Date().toISOString();
      const newGame: Game = {
        id: uid('g'),
        player_id: targetPlayerId,
        game_type: input.game_type,
        season_id: seasonId,
        match_id: input.match_id ?? null,
        challenge_id: input.challenge_id ?? null,
        game_number: input.game_number ?? 1,
        scratch_score: input.scratch_score,
        handicap_applied,
        total_score: input.scratch_score + handicap_applied,
        strikes: input.strikes,
        spares: input.spares,
        opens: input.opens,
        splits_converted: input.splits_converted ?? 0,
        max_strike_streak: maxStrikeStreak,
        is_clean_game: isCleanGame,
        is_official: isOfficial,
        verification_status: verificationStatus,
        frames: input.frames ?? null,
        alley_name: input.alley_name || currentUser.home_alley || 'Metro Lanes',
        scoresheet_image_url: input.scoresheet_image_url ?? null,
        ocr_parsed: Boolean(input.ocr_parsed),
        played_at: playedAt,
        notes: input.notes,
        created_at: new Date().toISOString(),
      };

      if (!isDemoMode && supabase) {
        const { data, error } = await supabase
          .from('games')
          .insert({
            player_id: newGame.player_id,
            game_type: newGame.game_type,
            season_id: newGame.season_id,
            match_id: newGame.match_id,
            challenge_id: newGame.challenge_id,
            game_number: newGame.game_number,
            scratch_score: newGame.scratch_score,
            handicap_applied: newGame.handicap_applied,
            total_score: newGame.total_score,
            strikes: newGame.strikes,
            spares: newGame.spares,
            opens: newGame.opens,
            splits_converted: newGame.splits_converted,
            max_strike_streak: newGame.max_strike_streak,
            is_clean_game: newGame.is_clean_game,
            is_official: newGame.is_official,
            verification_status: newGame.verification_status,
            frames: newGame.frames,
            alley_name: newGame.alley_name,
            scoresheet_image_url: newGame.scoresheet_image_url,
            ocr_parsed: newGame.ocr_parsed,
            played_at: newGame.played_at,
            notes: newGame.notes,
          })
          .select()
          .single();
        if (error) throw error;
        newGame.id = data.id;
      }

      let updatedMatchToPersist: Match | null = null;
      const opponentNotifs: AppNotification[] = [];

      setState((prev) => {
        const nextGames = [newGame, ...prev.games];
        let nextMatches = prev.matches;

        if (newGame.match_id) {
          const mSeason = season ?? prev.seasons.find((s) => s.id === seasonId) ?? null;
          nextMatches = prev.matches.map((m) => {
            if (m.id !== newGame.match_id) return m;
            // When player marks match completed, put into pending_confirmation unless admin/shootout
            const shouldCompleteNow = Boolean(input.markMatchCompleted);
            const updated = recalculateMatchFromGames(
              m,
              nextGames,
              prev.seasonEntries,
              false, // keep match pending opponent 1-tap confirmation if markMatchCompleted is requested
              mSeason,
              input.manualBonusAwards,
            );
            const finalUpdated: Match = shouldCompleteNow
              ? {
                  ...updated,
                  score_status: 'pending_confirmation',
                  submitted_by: currentUser.id,
                }
              : updated;
            updatedMatchToPersist = finalUpdated;

            if (shouldCompleteNow) {
              const myEntry = prev.seasonEntries.find(
                (e) => e.season_id === m.season_id && e.player_id === currentUser.id,
              );
              const oppTeamId =
                myEntry?.team_id === m.home_team_id ? m.away_team_id : m.home_team_id;
              const oppIds = prev.seasonEntries
                .filter((e) => e.season_id === m.season_id && e.team_id === oppTeamId)
                .map((e) => e.player_id);
              for (const oid of oppIds) {
                opponentNotifs.push({
                  id: uid('n'),
                  user_id: oid,
                  type: 'score',
                  title: 'Confirm Match Score',
                  body: `${currentUser.display_name} submitted scores for Round ${m.round_number}. Tap to verify!`,
                  link_to: `/compete?seasonId=${m.season_id}&tab=matches`,
                  read: false,
                  created_at: new Date().toISOString(),
                });
              }
            }
            return finalUpdated;
          });
        }

        const nextPosts = [...prev.feedPosts];
        if (input.shareToFeed) {
          nextPosts.unshift({
            id: uid('fp'),
            author_id: currentUser.id,
            post_type: newGame.scratch_score >= 200 ? 'high_game' : 'score_share',
            content:
              input.notes?.trim() ||
              `Rolled a ${newGame.scratch_score} ${newGame.game_type === 'tournament' ? 'league' : newGame.game_type} game at ${newGame.alley_name}! (${newGame.strikes} strikes, ${newGame.spares} spares)`,
            image_url: newGame.scoresheet_image_url,
            related_game_id: newGame.id,
            related_match_id: newGame.match_id ?? null,
            created_at: new Date().toISOString(),
          });
        }

        return {
          ...prev,
          games: nextGames,
          matches: nextMatches,
          feedPosts: nextPosts,
          notifications: [...opponentNotifs, ...prev.notifications],
        };
      });

      if (!isDemoMode && supabase && updatedMatchToPersist) {
        const m = updatedMatchToPersist as Match;
        await supabase
          .from('matches')
          .update({
            status: m.status,
            home_total_pins: m.home_total_pins,
            away_total_pins: m.away_total_pins,
            home_bonus_points: m.home_bonus_points ?? 0,
            away_bonus_points: m.away_bonus_points ?? 0,
            bonus_awards: m.bonus_awards ?? [],
            home_points: m.home_points,
            away_points: m.away_points,
            score_status: m.score_status ?? 'none',
            submitted_by: m.submitted_by ?? null,
            winner_team_id: m.winner_team_id,
            completed_at: m.completed_at,
          })
          .eq('id', m.id);
      }

      if (!isDemoMode && supabase && opponentNotifs.length > 0) {
        await supabase.from('notifications').insert(
          opponentNotifs.map((n) => ({
            user_id: n.user_id,
            type: n.type,
            title: n.title,
            body: n.body,
            link_to: n.link_to,
            read: false,
          })),
        );
      }

      if (!isDemoMode && supabase && input.shareToFeed) {
        await supabase.from('feed_posts').insert({
          author_id: currentUser.id,
          post_type: newGame.scratch_score >= 200 ? 'high_game' : 'score_share',
          content:
            input.notes?.trim() ||
            `Rolled a ${newGame.scratch_score} ${newGame.game_type} game at ${newGame.alley_name}!`,
          image_url: newGame.scoresheet_image_url,
          related_game_id: newGame.id,
          related_match_id: newGame.match_id ?? null,
        });
      }

      return newGame;
    },
    [currentUser, state.seasons, state.games, state.matches, state.challenges, isDemoMode],
  );

  const confirmMatchScores = useCallback(
    async (matchId: string) => {
      if (!currentUser) return;
      const target = state.matches.find((m) => m.id === matchId);
      if (!target) return;
      const season = state.seasons.find((s) => s.id === target.season_id) ?? null;

      const updated = recalculateMatchFromGames(
        target,
        state.games,
        state.seasonEntries,
        true,
        season,
      );
      const confirmedMatch: Match = {
        ...updated,
        score_status: 'confirmed',
        confirmed_by: currentUser.id,
        confirmed_at: new Date().toISOString(),
      };

      if (!isDemoMode && supabase) {
        await supabase
          .from('matches')
          .update({
            status: confirmedMatch.status,
            home_total_pins: confirmedMatch.home_total_pins,
            away_total_pins: confirmedMatch.away_total_pins,
            home_bonus_points: confirmedMatch.home_bonus_points ?? 0,
            away_bonus_points: confirmedMatch.away_bonus_points ?? 0,
            bonus_awards: confirmedMatch.bonus_awards ?? [],
            home_points: confirmedMatch.home_points,
            away_points: confirmedMatch.away_points,
            winner_team_id: confirmedMatch.winner_team_id,
            score_status: 'confirmed',
            confirmed_by: currentUser.id,
            confirmed_at: confirmedMatch.confirmed_at,
            completed_at: confirmedMatch.completed_at,
          })
          .eq('id', matchId);
      }

      let advancedNextMatch: Match | null = null;
      setState((prev) => {
        let nextMatches = prev.matches.map((m) => (m.id === matchId ? confirmedMatch : m));
        if (confirmedMatch.next_match_id && confirmedMatch.winner_team_id) {
          nextMatches = advanceKnockoutWinner(nextMatches, confirmedMatch);
          advancedNextMatch = nextMatches.find((m) => m.id === confirmedMatch.next_match_id) ?? null;
        }
        return {
          ...prev,
          matches: nextMatches,
          games: prev.games.map((g) =>
            g.match_id === matchId ? { ...g, verification_status: 'verified' } : g,
          ),
        };
      });

      if (!isDemoMode && supabase && advancedNextMatch) {
        const nm = advancedNextMatch as Match;
        await supabase
          .from('matches')
          .update({
            home_team_id: nm.home_team_id,
            away_team_id: nm.away_team_id,
          })
          .eq('id', nm.id);
      }

      if (target.submitted_by && target.submitted_by !== currentUser.id) {
        await pushNotifications([
          {
            id: uid('n'),
            user_id: target.submitted_by,
            type: 'score',
            title: 'Match Score Confirmed ✓',
            body: `${currentUser.display_name} confirmed your Round ${target.round_number} match scores.`,
            link_to: `/compete?seasonId=${target.season_id}&tab=matches`,
            read: false,
            created_at: new Date().toISOString(),
          },
        ]);
      }
    },
    [currentUser, state.matches, state.seasons, state.games, state.seasonEntries, isDemoMode, pushNotifications],
  );

  const disputeMatchScores = useCallback(
    async (matchId: string, reason?: string) => {
      if (!currentUser) return;
      const target = state.matches.find((m) => m.id === matchId);
      if (!target) return;

      if (!isDemoMode && supabase) {
        await supabase.from('matches').update({ score_status: 'disputed' }).eq('id', matchId);
      }
      setState((prev) => ({
        ...prev,
        matches: prev.matches.map((m) =>
          m.id === matchId ? { ...m, score_status: 'disputed' } : m,
        ),
      }));

      const adminIds = state.profiles
        .filter((p) => p.role === 'admin' && p.id !== currentUser.id)
        .map((p) => p.id);
      const notifyIds = Array.from(
        new Set([...adminIds, ...(target.submitted_by ? [target.submitted_by] : [])]),
      ).filter((id) => id !== currentUser.id);

      await pushNotifications(
        notifyIds.map((uidTarget) => ({
          id: uid('n'),
          user_id: uidTarget,
          type: 'score',
          title: 'Match Score Flagged for Review',
          body: `${currentUser.display_name} flagged Round ${target.round_number} scores${reason ? `: ${reason}` : '.'}`,
          link_to: '/admin',
          read: false,
          created_at: new Date().toISOString(),
        })),
      );
    },
    [currentUser, state.matches, state.profiles, isDemoMode, pushNotifications],
  );

  const enterSeason = useCallback(
    async (seasonId: string) => {
      if (!currentUser) return;
      const season = state.seasons.find((s) => s.id === seasonId);
      if (!season) return;

      const existing = state.seasonEntries.find(
        (e) => e.season_id === seasonId && e.player_id === currentUser.id,
      );
      if (existing) return;

      let autoTeamId: string | null = null;
      const newTeam =
        season.format === 'singles'
          ? {
              id: uid('t'),
              season_id: seasonId,
              name: currentUser.display_name,
              captain_id: currentUser.id,
              invite_code: makeInviteCode(),
              is_looking_for_partner: false,
              created_at: new Date().toISOString(),
            }
          : null;

      if (newTeam) autoTeamId = newTeam.id;

      const newEntry = {
        id: uid('se'),
        season_id: seasonId,
        player_id: currentUser.id,
        team_id: autoTeamId,
        payment_status:
          season.entry_fee_cents === 0 ? ('waived' as PaymentStatus) : ('unpaid' as PaymentStatus),
        entered_at: new Date().toISOString(),
      };

      if (!isDemoMode && supabase) {
        if (newTeam) {
          const { data: tData, error: tErr } = await supabase
            .from('teams')
            .insert({
              season_id: seasonId,
              name: newTeam.name,
              captain_id: currentUser.id,
              invite_code: newTeam.invite_code,
              is_looking_for_partner: false,
            })
            .select()
            .single();
          if (tErr) throw tErr;
          newTeam.id = tData.id;
          newEntry.team_id = tData.id;
        }
        const { data: eData, error: eErr } = await supabase
          .from('season_entries')
          .insert({
            season_id: seasonId,
            player_id: currentUser.id,
            team_id: newEntry.team_id,
            payment_status: 'unpaid',
          })
          .select()
          .single();
        if (eErr) throw eErr;
        newEntry.id = eData.id;
      }

      setState((prev) => ({
        ...prev,
        teams: newTeam ? [...prev.teams, newTeam] : prev.teams,
        seasonEntries: [...prev.seasonEntries, newEntry],
      }));
    },
    [currentUser, state.seasons, state.seasonEntries, isDemoMode],
  );

  const createTeam = useCallback(
    async (seasonId: string, name: string, isLookingForPartner: boolean) => {
      if (!currentUser) return;
      const newTeam = {
        id: uid('t'),
        season_id: seasonId,
        name: name.trim(),
        captain_id: currentUser.id,
        invite_code: makeInviteCode(),
        is_looking_for_partner: isLookingForPartner,
        created_at: new Date().toISOString(),
      };

      if (!isDemoMode && supabase) {
        const { data, error } = await supabase
          .from('teams')
          .insert({
            season_id: seasonId,
            name: newTeam.name,
            captain_id: currentUser.id,
            invite_code: newTeam.invite_code,
            is_looking_for_partner: isLookingForPartner,
          })
          .select()
          .single();
        if (error) throw error;
        newTeam.id = data.id;
        await supabase
          .from('season_entries')
          .update({ team_id: newTeam.id })
          .eq('season_id', seasonId)
          .eq('player_id', currentUser.id);
      }

      setState((prev) => ({
        ...prev,
        teams: [...prev.teams, newTeam],
        seasonEntries: prev.seasonEntries.map((e) =>
          e.season_id === seasonId && e.player_id === currentUser.id
            ? { ...e, team_id: newTeam.id }
            : e,
        ),
      }));
    },
    [currentUser, isDemoMode],
  );

  const joinTeam = useCallback(
    async (
      seasonId: string,
      teamIdOrInviteCode: string,
    ): Promise<{ ok: boolean; error?: string }> => {
      if (!currentUser) return { ok: false, error: 'Sign in first' };
      const needle = teamIdOrInviteCode.trim().toUpperCase();
      const target = state.teams.find(
        (t) =>
          t.season_id === seasonId &&
          (t.id === teamIdOrInviteCode || t.invite_code.toUpperCase() === needle),
      );
      if (!target) return { ok: false, error: 'No team found with that invite code.' };

      const memberCount = state.seasonEntries.filter(
        (e) => e.season_id === seasonId && e.team_id === target.id,
      ).length;
      if (memberCount >= 2) return { ok: false, error: 'That doubles team already has 2 bowlers.' };

      if (!isDemoMode && supabase) {
        const { error } = await supabase
          .from('season_entries')
          .update({ team_id: target.id })
          .eq('season_id', seasonId)
          .eq('player_id', currentUser.id);
        if (error) return { ok: false, error: error.message };
        await supabase.from('teams').update({ is_looking_for_partner: false }).eq('id', target.id);
      }

      setState((prev) => ({
        ...prev,
        teams: prev.teams.map((t) =>
          t.id === target.id ? { ...t, is_looking_for_partner: false } : t,
        ),
        seasonEntries: prev.seasonEntries.map((e) =>
          e.season_id === seasonId && e.player_id === currentUser.id
            ? { ...e, team_id: target.id }
            : e,
        ),
      }));
      return { ok: true };
    },
    [currentUser, state.teams, state.seasonEntries, isDemoMode],
  );

  const toggleLookingForPartner = useCallback(
    async (teamId: string) => {
      const target = state.teams.find((t) => t.id === teamId);
      if (!target) return;
      const nextVal = !target.is_looking_for_partner;
      if (!isDemoMode && supabase) {
        await supabase.from('teams').update({ is_looking_for_partner: nextVal }).eq('id', teamId);
      }
      setState((prev) => ({
        ...prev,
        teams: prev.teams.map((t) =>
          t.id === teamId ? { ...t, is_looking_for_partner: nextVal } : t,
        ),
      }));
    },
    [state.teams, isDemoMode],
  );

  const bookGame = useCallback(
    async (input: BookGameInput): Promise<Booking> => {
      if (!currentUser) throw new Error('Not signed in');
      const allParticipants = Array.from(new Set([currentUser.id, ...input.participantIds]));
      const newBooking: Booking = {
        id: uid('b'),
        created_by: currentUser.id,
        title: input.title,
        booking_type: input.booking_type,
        match_id: input.match_id ?? null,
        alley_name: input.alley_name,
        lane_number: input.lane_number,
        scheduled_at: input.scheduled_at,
        status: 'confirmed',
        notes: input.notes,
        created_at: new Date().toISOString(),
      };

      if (!isDemoMode && supabase) {
        const { data, error } = await supabase
          .from('bookings')
          .insert({
            created_by: newBooking.created_by,
            title: newBooking.title,
            booking_type: newBooking.booking_type,
            match_id: newBooking.match_id,
            alley_name: newBooking.alley_name,
            lane_number: newBooking.lane_number,
            scheduled_at: newBooking.scheduled_at,
            status: 'confirmed',
            notes: newBooking.notes,
          })
          .select()
          .single();
        if (error) throw error;
        newBooking.id = data.id;

        await supabase.from('booking_participants').insert(
          allParticipants.map((pid) => ({
            booking_id: newBooking.id,
            player_id: pid,
            rsvp: pid === currentUser.id ? 'accepted' : 'invited',
          })),
        );

        if (input.match_id) {
          await supabase
            .from('matches')
            .update({
              status: 'booked',
              scheduled_at: input.scheduled_at,
              alley_name: input.alley_name,
              lane_info: input.lane_number,
            })
            .eq('id', input.match_id);
        }
      }

      const newParticipants = allParticipants.map((pid) => ({
        booking_id: newBooking.id,
        player_id: pid,
        rsvp: (pid === currentUser.id ? 'accepted' : 'invited') as RsvpStatus,
      }));

      const newNotifs: AppNotification[] = allParticipants
        .filter((pid) => pid !== currentUser.id)
        .map((pid) => ({
          id: uid('n'),
          user_id: pid,
          type: 'booking',
          title: `Lane Booked: ${newBooking.title}`,
          body: `${currentUser.display_name} booked ${newBooking.alley_name} for ${new Date(
            newBooking.scheduled_at,
          ).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}.`,
          link_to: '/compete',
          read: false,
          created_at: new Date().toISOString(),
        }));

      setState((prev) => ({
        ...prev,
        bookings: [newBooking, ...prev.bookings],
        bookingParticipants: [...prev.bookingParticipants, ...newParticipants],
        matches: input.match_id
          ? prev.matches.map((m) =>
              m.id === input.match_id
                ? {
                    ...m,
                    status: m.status === 'completed' ? 'completed' : 'booked',
                    scheduled_at: input.scheduled_at,
                    alley_name: input.alley_name,
                    lane_info: input.lane_number || m.lane_info,
                  }
                : m,
            )
          : prev.matches,
        notifications: [...newNotifs, ...prev.notifications],
      }));

      return newBooking;
    },
    [currentUser, isDemoMode],
  );

  const updateBookingStatus = useCallback(
    async (bookingId: string, status: BookingStatus) => {
      if (!isDemoMode && supabase) {
        await supabase.from('bookings').update({ status }).eq('id', bookingId);
      }
      setState((prev) => ({
        ...prev,
        bookings: prev.bookings.map((b) => (b.id === bookingId ? { ...b, status } : b)),
      }));
    },
    [isDemoMode],
  );

  const respondBooking = useCallback(
    async (bookingId: string, rsvp: RsvpStatus) => {
      if (!currentUser) return;
      if (!isDemoMode && supabase) {
        await supabase
          .from('booking_participants')
          .update({ rsvp })
          .eq('booking_id', bookingId)
          .eq('player_id', currentUser.id);
      }
      setState((prev) => ({
        ...prev,
        bookingParticipants: prev.bookingParticipants.map((bp) =>
          bp.booking_id === bookingId && bp.player_id === currentUser.id ? { ...bp, rsvp } : bp,
        ),
      }));
    },
    [currentUser, isDemoMode],
  );

  // Match Time Proposals (Turn-based + Doubles Voting)
  const proposeMatchTime = useCallback(
    async (input: {
      matchId: string;
      proposedAt: string;
      alleyName: string;
      laneInfo?: string;
      note?: string;
      counterToId?: string | null;
    }) => {
      if (!currentUser) return;
      const match = state.matches.find((m) => m.id === input.matchId);
      if (!match) return;

      const proposal: MatchTimeProposal = {
        id: uid('mtp'),
        match_id: input.matchId,
        proposed_by: currentUser.id,
        proposed_at: input.proposedAt,
        alley_name: input.alleyName.trim() || 'Metro Lanes',
        lane_info: input.laneInfo?.trim() || null,
        note: input.note?.trim() || null,
        is_confirmed: false,
        status: 'pending',
        counter_to_id: input.counterToId ?? null,
        created_at: new Date().toISOString(),
      };

      if (!isDemoMode && supabase) {
        if (input.counterToId) {
          await supabase
            .from('match_time_proposals')
            .update({ status: 'countered' })
            .eq('id', input.counterToId);
        }
        const { data, error } = await supabase
          .from('match_time_proposals')
          .insert({
            match_id: proposal.match_id,
            proposed_by: proposal.proposed_by,
            proposed_at: proposal.proposed_at,
            alley_name: proposal.alley_name,
            lane_info: proposal.lane_info,
            note: proposal.note,
            is_confirmed: false,
            status: 'pending',
            counter_to_id: proposal.counter_to_id,
          })
          .select()
          .single();
        if (error) throw error;
        proposal.id = data.id;

        await supabase.from('match_time_votes').upsert({
          proposal_id: proposal.id,
          player_id: currentUser.id,
          vote: 'yes',
        });
      }

      const participantIds = state.seasonEntries
        .filter(
          (e) =>
            e.season_id === match.season_id &&
            (e.team_id === match.home_team_id || e.team_id === match.away_team_id) &&
            e.player_id !== currentUser.id,
        )
        .map((e) => e.player_id);

      const notifs: AppNotification[] = participantIds.map((pid) => ({
        id: uid('n'),
        user_id: pid,
        type: 'match',
        title: input.counterToId
          ? `Counter-Proposal for Round ${match.round_number}`
          : `New Match Time Proposed (Round ${match.round_number})`,
        body: `${currentUser.display_name} proposed ${new Date(proposal.proposed_at).toLocaleString([], {
          weekday: 'short',
          month: 'short',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        })} at ${proposal.alley_name}.`,
        link_to: `/compete?seasonId=${match.season_id}&tab=matches`,
        read: false,
        created_at: new Date().toISOString(),
      }));

      setState((prev) => ({
        ...prev,
        matchTimeProposals: [
          proposal,
          ...prev.matchTimeProposals.map((p) =>
            p.id === input.counterToId ? { ...p, status: 'countered' as const } : p,
          ),
        ],
        matchTimeVotes: [
          ...prev.matchTimeVotes,
          { proposal_id: proposal.id, player_id: currentUser.id, vote: 'yes', updated_at: new Date().toISOString() },
        ],
        notifications: [...notifs, ...prev.notifications],
      }));
    },
    [currentUser, state.matches, state.seasonEntries, isDemoMode],
  );

  const voteMatchProposal = useCallback(
    async (proposalId: string, vote: ProposalVoteValue) => {
      if (!currentUser) return;
      const nowIso = new Date().toISOString();
      if (!isDemoMode && supabase) {
        await supabase.from('match_time_votes').upsert({
          proposal_id: proposalId,
          player_id: currentUser.id,
          vote,
          updated_at: nowIso,
        });
      }
      setState((prev) => {
        const filtered = prev.matchTimeVotes.filter(
          (v) => !(v.proposal_id === proposalId && v.player_id === currentUser.id),
        );
        return {
          ...prev,
          matchTimeVotes: [
            ...filtered,
            { proposal_id: proposalId, player_id: currentUser.id, vote, updated_at: nowIso },
          ],
        };
      });
    },
    [currentUser, isDemoMode],
  );

  const confirmMatchProposal = useCallback(
    async (proposalId: string) => {
      if (!currentUser) return;
      const prop = state.matchTimeProposals.find((p) => p.id === proposalId);
      if (!prop) return;
      const match = state.matches.find((m) => m.id === prop.match_id);
      if (!match) return;

      if (!isDemoMode && supabase) {
        await supabase
          .from('match_time_proposals')
          .update({ is_confirmed: true, status: 'accepted' })
          .eq('id', proposalId);
        await supabase
          .from('matches')
          .update({
            status: match.status === 'completed' ? 'completed' : 'booked',
            scheduled_at: prop.proposed_at,
            alley_name: prop.alley_name,
            lane_info: prop.lane_info,
          })
          .eq('id', match.id);
      }

      const participantIds = state.seasonEntries
        .filter(
          (e) =>
            e.season_id === match.season_id &&
            (e.team_id === match.home_team_id || e.team_id === match.away_team_id) &&
            e.player_id !== currentUser.id,
        )
        .map((e) => e.player_id);

      const notifs: AppNotification[] = participantIds.map((pid) => ({
        id: uid('n'),
        user_id: pid,
        type: 'match',
        title: `Round ${match.round_number} Locked In! 📅`,
        body: `Agreed for ${new Date(prop.proposed_at).toLocaleString([], {
          weekday: 'short',
          month: 'short',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        })} at ${prop.alley_name}. Add it to your calendar!`,
        link_to: `/compete?seasonId=${match.season_id}&tab=matches`,
        read: false,
        created_at: new Date().toISOString(),
      }));

      setState((prev) => ({
        ...prev,
        matchTimeProposals: prev.matchTimeProposals.map((p) =>
          p.id === proposalId
            ? { ...p, is_confirmed: true, status: 'accepted' }
            : p.match_id === match.id
              ? { ...p, is_confirmed: false }
              : p,
        ),
        matches: prev.matches.map((m) =>
          m.id === match.id
            ? {
                ...m,
                status: m.status === 'completed' ? 'completed' : 'booked',
                scheduled_at: prop.proposed_at,
                alley_name: prop.alley_name,
                lane_info: prop.lane_info ?? m.lane_info,
              }
            : m,
        ),
        notifications: [...notifs, ...prev.notifications],
      }));
    },
    [currentUser, state.matchTimeProposals, state.matches, state.seasonEntries, isDemoMode],
  );

  const declineMatchProposal = useCallback(
    async (proposalId: string) => {
      if (!currentUser) return;
      if (!isDemoMode && supabase) {
        await supabase
          .from('match_time_proposals')
          .update({ status: 'declined' })
          .eq('id', proposalId);
      }
      setState((prev) => ({
        ...prev,
        matchTimeProposals: prev.matchTimeProposals.map((p) =>
          p.id === proposalId ? { ...p, status: 'declined' } : p,
        ),
      }));
    },
    [currentUser, isDemoMode],
  );

  // Challenges / Practice & Competitive Match Invites
  const createChallenge = useCallback(
    async (input: {
      opponent_id: string | null;
      format: ChallengeFormat;
      challenge_mode?: ChallengeMode;
      games_count: number;
      stakes?: string;
      proposed_at: string;
      alley_name: string;
      lane_info?: string;
      notes?: string;
    }) => {
      if (!currentUser) return;
      const mode: ChallengeMode = input.challenge_mode ?? (input.format === 'casual' ? 'practice' : 'competitive');
      const countsForHandicap = mode === 'competitive';
      const gamesCount = mode === 'competitive' ? 3 : input.games_count;

      const newChallenge: Challenge = {
        id: uid('c'),
        challenger_id: currentUser.id,
        opponent_id: input.opponent_id,
        format: input.format,
        challenge_mode: mode,
        counts_for_handicap: countsForHandicap,
        games_count: gamesCount,
        stakes: input.stakes,
        proposed_at: input.proposed_at,
        alley_name: input.alley_name,
        lane_info: input.lane_info,
        notes: input.notes,
        status: 'pending',
        score_status: 'none',
        created_at: new Date().toISOString(),
      };

      if (!isDemoMode && supabase) {
        const { data, error } = await supabase
          .from('challenges')
          .insert({
            challenger_id: currentUser.id,
            opponent_id: input.opponent_id,
            format: input.format,
            challenge_mode: mode,
            counts_for_handicap: countsForHandicap,
            games_count: gamesCount,
            stakes: input.stakes,
            proposed_at: input.proposed_at,
            alley_name: input.alley_name,
            lane_info: input.lane_info,
            notes: input.notes,
            status: 'pending',
            score_status: 'none',
          })
          .select()
          .single();
        if (error) throw error;
        newChallenge.id = data.id;
      }

      const notif: AppNotification | null = input.opponent_id
        ? {
            id: uid('n'),
            user_id: input.opponent_id,
            type: 'challenge',
            title:
              mode === 'practice'
                ? `Practice Invite from ${currentUser.display_name}`
                : `Official Match Challenge from ${currentUser.display_name}`,
            body: `${input.games_count} games at ${input.alley_name}${input.stakes ? ` • ${input.stakes}` : ''}`,
            link_to: '/feed?tab=challenges',
            read: false,
            created_at: new Date().toISOString(),
          }
        : null;

      setState((prev) => ({
        ...prev,
        challenges: [newChallenge, ...prev.challenges],
        notifications: notif ? [notif, ...prev.notifications] : prev.notifications,
      }));
    },
    [currentUser, isDemoMode],
  );

  const respondChallenge = useCallback(
    async (challengeId: string, accept: boolean) => {
      if (!currentUser) return;
      const existing = state.challenges.find((c) => c.id === challengeId);
      if (!existing) return;

      const status = accept ? 'accepted' : 'declined';
      const opponent_id = existing.opponent_id ?? (accept ? currentUser.id : null);
      const finalAt = existing.counter_proposed_at ?? existing.proposed_at;
      const finalAlley = existing.counter_alley_name ?? existing.alley_name;

      if (!isDemoMode && supabase) {
        await supabase
          .from('challenges')
          .update({
            status,
            opponent_id,
            proposed_at: finalAt,
            alley_name: finalAlley,
          })
          .eq('id', challengeId);
      }

      const recipient =
        existing.challenger_id === currentUser.id ? existing.opponent_id : existing.challenger_id;

      setState((prev) => ({
        ...prev,
        challenges: prev.challenges.map((c) =>
          c.id === challengeId
            ? { ...c, status, opponent_id, proposed_at: finalAt, alley_name: finalAlley }
            : c,
        ),
        notifications: recipient
          ? [
              {
                id: uid('n'),
                user_id: recipient,
                type: 'challenge',
                title: accept ? 'Match Invite Accepted! 🎳' : 'Match Invite Declined',
                body: `${currentUser.display_name} ${accept ? 'accepted' : 'declined'} your ${existing.challenge_mode === 'practice' ? 'practice' : 'competitive match'} invite at ${finalAlley}.`,
                link_to: '/feed?tab=challenges',
                read: false,
                created_at: new Date().toISOString(),
              },
              ...prev.notifications,
            ]
          : prev.notifications,
      }));
    },
    [currentUser, state.challenges, isDemoMode],
  );

  const counterChallenge = useCallback(
    async (challengeId: string, proposedAt: string, alleyName: string) => {
      if (!currentUser) return;
      const existing = state.challenges.find((c) => c.id === challengeId);
      if (!existing) return;

      if (!isDemoMode && supabase) {
        await supabase
          .from('challenges')
          .update({
            status: 'pending',
            counter_proposed_at: proposedAt,
            counter_alley_name: alleyName.trim(),
            counter_proposed_by: currentUser.id,
          })
          .eq('id', challengeId);
      }

      const recipient =
        existing.challenger_id === currentUser.id ? existing.opponent_id : existing.challenger_id;

      setState((prev) => ({
        ...prev,
        challenges: prev.challenges.map((c) =>
          c.id === challengeId
            ? {
                ...c,
                status: 'pending',
                counter_proposed_at: proposedAt,
                counter_alley_name: alleyName.trim(),
                counter_proposed_by: currentUser.id,
              }
            : c,
        ),
        notifications: recipient
          ? [
              {
                id: uid('n'),
                user_id: recipient,
                type: 'challenge',
                title: 'New Time Counter-Proposed',
                body: `${currentUser.display_name} suggested ${new Date(proposedAt).toLocaleString([], {
                  weekday: 'short',
                  month: 'short',
                  day: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })} at ${alleyName}.`,
                link_to: '/feed?tab=challenges',
                read: false,
                created_at: new Date().toISOString(),
              },
              ...prev.notifications,
            ]
          : prev.notifications,
      }));
    },
    [currentUser, state.challenges, isDemoMode],
  );

  const completeChallenge = useCallback(
    async (challengeId: string, challengerScore: number, opponentScore: number) => {
      if (!currentUser) return;
      const target = state.challenges.find((c) => c.id === challengeId);
      if (!target) return;
      const winner_id =
        challengerScore > opponentScore
          ? target.challenger_id
          : opponentScore > challengerScore
            ? target.opponent_id
            : null;

      const isCompetitive = (target.challenge_mode ?? 'competitive') === 'competitive';
      const nextScoreStatus = isCompetitive ? 'pending_confirmation' : 'confirmed';
      const nextStatus = isCompetitive ? 'accepted' : 'completed';

      if (!isDemoMode && supabase) {
        await supabase
          .from('challenges')
          .update({
            status: nextStatus,
            score_status: nextScoreStatus,
            submitted_by: currentUser.id,
            challenger_score: challengerScore,
            opponent_score: opponentScore,
            winner_id,
          })
          .eq('id', challengeId);
      }

      const opponentToNotify =
        target.challenger_id === currentUser.id ? target.opponent_id : target.challenger_id;

      setState((prev) => ({
        ...prev,
        challenges: prev.challenges.map((c) =>
          c.id === challengeId
            ? {
                ...c,
                status: nextStatus,
                score_status: nextScoreStatus,
                submitted_by: currentUser.id,
                challenger_score: challengerScore,
                opponent_score: opponentScore,
                winner_id,
              }
            : c,
        ),
        notifications:
          isCompetitive && opponentToNotify
            ? [
                {
                  id: uid('n'),
                  user_id: opponentToNotify,
                  type: 'score',
                  title: 'Confirm Official Match Score',
                  body: `${currentUser.display_name} submitted ${challengerScore} - ${opponentScore}. Tap to confirm!`,
                  link_to: '/feed?tab=challenges',
                  read: false,
                  created_at: new Date().toISOString(),
                },
                ...prev.notifications,
              ]
            : prev.notifications,
      }));
    },
    [currentUser, state.challenges, isDemoMode],
  );

  const confirmChallengeScores = useCallback(
    async (challengeId: string) => {
      if (!currentUser) return;
      const target = state.challenges.find((c) => c.id === challengeId);
      if (!target) return;

      if (!isDemoMode && supabase) {
        await supabase
          .from('challenges')
          .update({
            status: 'completed',
            score_status: 'confirmed',
            confirmed_by: currentUser.id,
          })
          .eq('id', challengeId);
        await supabase
          .from('games')
          .update({ verification_status: 'verified' })
          .eq('challenge_id', challengeId);
      }

      setState((prev) => ({
        ...prev,
        challenges: prev.challenges.map((c) =>
          c.id === challengeId
            ? { ...c, status: 'completed', score_status: 'confirmed', confirmed_by: currentUser.id }
            : c,
        ),
        games: prev.games.map((g) =>
          g.challenge_id === challengeId ? { ...g, verification_status: 'verified' } : g,
        ),
      }));
    },
    [currentUser, state.challenges, isDemoMode],
  );

  const disputeChallengeScores = useCallback(
    async (challengeId: string) => {
      if (!currentUser) return;
      if (!isDemoMode && supabase) {
        await supabase
          .from('challenges')
          .update({ score_status: 'disputed' })
          .eq('id', challengeId);
      }
      setState((prev) => ({
        ...prev,
        challenges: prev.challenges.map((c) =>
          c.id === challengeId ? { ...c, score_status: 'disputed' } : c,
        ),
      }));
    },
    [currentUser, isDemoMode],
  );

  const markCalendarAdded = useCallback(
    async (
      entityType: CalendarExport['entity_type'],
      entityId: string,
      provider: CalendarExport['provider'],
    ) => {
      if (!currentUser) return;
      const record: CalendarExport = {
        user_id: currentUser.id,
        entity_type: entityType,
        entity_id: entityId,
        provider,
        exported_at: new Date().toISOString(),
      };
      if (!isDemoMode && supabase) {
        await supabase.from('calendar_exports').upsert(record);
      }
      setState((prev) => ({
        ...prev,
        calendarExports: [
          ...prev.calendarExports.filter(
            (c) =>
              !(c.user_id === currentUser.id && c.entity_type === entityType && c.entity_id === entityId),
          ),
          record,
        ],
      }));
    },
    [currentUser, isDemoMode],
  );

  const isCalendarAdded = useCallback(
    (entityType: CalendarExport['entity_type'], entityId: string) => {
      if (!currentUser) return false;
      return state.calendarExports.some(
        (c) => c.user_id === currentUser.id && c.entity_type === entityType && c.entity_id === entityId,
      );
    },
    [currentUser, state.calendarExports],
  );

  const createFeedPost = useCallback(
    async (input: CreateFeedPostInput) => {
      if (!currentUser) return;
      const newPost: FeedPost = {
        id: uid('fp'),
        author_id: currentUser.id,
        post_type: input.post_type,
        content: input.content.trim(),
        image_url: input.image_url ?? null,
        video_url: input.video_url ?? null,
        youtube_url: input.youtube_url ?? null,
        achievement_id: input.achievement_id ?? null,
        plan_alley: input.plan_alley ?? null,
        plan_starts_at: input.plan_starts_at ?? null,
        plan_spots: input.plan_spots ?? null,
        hype_label: input.hype_label ?? null,
        related_match_id: input.related_match_id ?? null,
        related_game_id: input.related_game_id ?? null,
        created_at: new Date().toISOString(),
      };

      if (!isDemoMode && supabase) {
        const { data, error } = await supabase
          .from('feed_posts')
          .insert({
            author_id: currentUser.id,
            post_type: newPost.post_type,
            content: newPost.content,
            image_url: newPost.image_url,
            video_url: newPost.video_url,
            youtube_url: newPost.youtube_url,
            achievement_id: newPost.achievement_id,
            plan_alley: newPost.plan_alley,
            plan_starts_at: newPost.plan_starts_at,
            plan_spots: newPost.plan_spots,
            hype_label: newPost.hype_label,
            related_match_id: newPost.related_match_id,
            related_game_id: newPost.related_game_id,
          })
          .select()
          .single();
        if (error) throw error;
        newPost.id = data.id;
      }

      setState((prev) => ({
        ...prev,
        feedPosts: [newPost, ...prev.feedPosts],
        feedPlanRsvps:
          newPost.post_type === 'open_plan'
            ? [
                ...prev.feedPlanRsvps,
                { post_id: newPost.id, player_id: currentUser.id, created_at: new Date().toISOString() },
              ]
            : prev.feedPlanRsvps,
      }));
    },
    [currentUser, isDemoMode],
  );

  const toggleLike = useCallback(
    async (postId: string) => {
      if (!currentUser) return;
      const exists = state.feedLikes.some(
        (l) => l.post_id === postId && l.player_id === currentUser.id,
      );

      if (!isDemoMode && supabase) {
        if (exists) {
          await supabase
            .from('feed_likes')
            .delete()
            .eq('post_id', postId)
            .eq('player_id', currentUser.id);
        } else {
          await supabase.from('feed_likes').insert({ post_id: postId, player_id: currentUser.id });
        }
      }

      setState((prev) => ({
        ...prev,
        feedLikes: exists
          ? prev.feedLikes.filter((l) => !(l.post_id === postId && l.player_id === currentUser.id))
          : [...prev.feedLikes, { post_id: postId, player_id: currentUser.id }],
      }));
    },
    [currentUser, state.feedLikes, isDemoMode],
  );

  const setFeedReaction = useCallback(
    async (postId: string, reaction: ReactionType) => {
      if (!currentUser) return;
      const existing = state.feedReactions.find(
        (r) => r.post_id === postId && r.player_id === currentUser.id,
      );
      const isSame = existing?.reaction === reaction;

      if (!isDemoMode && supabase) {
        if (isSame) {
          await supabase
            .from('feed_reactions')
            .delete()
            .eq('post_id', postId)
            .eq('player_id', currentUser.id);
        } else {
          await supabase.from('feed_reactions').upsert({
            post_id: postId,
            player_id: currentUser.id,
            reaction,
          });
        }
      }

      setState((prev) => ({
        ...prev,
        feedReactions: isSame
          ? prev.feedReactions.filter(
              (r) => !(r.post_id === postId && r.player_id === currentUser.id),
            )
          : [
              ...prev.feedReactions.filter(
                (r) => !(r.post_id === postId && r.player_id === currentUser.id),
              ),
              {
                post_id: postId,
                player_id: currentUser.id,
                reaction,
                created_at: new Date().toISOString(),
              },
            ],
      }));
    },
    [currentUser, state.feedReactions, isDemoMode],
  );

  const togglePlanRsvp = useCallback(
    async (postId: string) => {
      if (!currentUser) return;
      const exists = state.feedPlanRsvps.some(
        (r) => r.post_id === postId && r.player_id === currentUser.id,
      );
      if (!isDemoMode && supabase) {
        if (exists) {
          await supabase
            .from('feed_plan_rsvps')
            .delete()
            .eq('post_id', postId)
            .eq('player_id', currentUser.id);
        } else {
          await supabase
            .from('feed_plan_rsvps')
            .insert({ post_id: postId, player_id: currentUser.id });
        }
      }
      setState((prev) => ({
        ...prev,
        feedPlanRsvps: exists
          ? prev.feedPlanRsvps.filter(
              (r) => !(r.post_id === postId && r.player_id === currentUser.id),
            )
          : [
              ...prev.feedPlanRsvps,
              { post_id: postId, player_id: currentUser.id, created_at: new Date().toISOString() },
            ],
      }));
    },
    [currentUser, state.feedPlanRsvps, isDemoMode],
  );

  const addComment = useCallback(
    async (postId: string, content: string) => {
      if (!currentUser || !content.trim()) return;
      const newComment = {
        id: uid('fc'),
        post_id: postId,
        author_id: currentUser.id,
        content: content.trim(),
        created_at: new Date().toISOString(),
      };

      if (!isDemoMode && supabase) {
        const { data, error } = await supabase
          .from('feed_comments')
          .insert({ post_id: postId, author_id: currentUser.id, content: newComment.content })
          .select()
          .single();
        if (error) throw error;
        newComment.id = data.id;
      }

      setState((prev) => ({
        ...prev,
        feedComments: [...prev.feedComments, newComment],
      }));

      const mentionedProfiles = extractMentionedProfiles(
        newComment.content,
        state.profiles,
        currentUser.id,
      );
      if (mentionedProfiles.length > 0) {
        const snippet =
          newComment.content.length > 90
            ? `${newComment.content.slice(0, 87).trimEnd()}…`
            : newComment.content;
        const mentionNotifs: AppNotification[] = mentionedProfiles.map((tagged) => ({
          id: uid('n'),
          user_id: tagged.id,
          type: 'mention',
          title: `${currentUser.display_name} tagged you in a comment`,
          body: `"${snippet}"`,
          link_to: `/feed?post=${postId}&comment=${newComment.id}`,
          read: false,
          created_at: newComment.created_at,
        }));
        await pushNotifications(mentionNotifs);
      }
    },
    [currentUser, isDemoMode, state.profiles, pushNotifications],
  );

  const toggleFollow = useCallback(
    async (targetUserId: string) => {
      if (!currentUser || targetUserId === currentUser.id) return;
      const exists = state.follows.some(
        (f) => f.follower_id === currentUser.id && f.following_id === targetUserId,
      );

      if (!isDemoMode && supabase) {
        if (exists) {
          await supabase
            .from('follows')
            .delete()
            .eq('follower_id', currentUser.id)
            .eq('following_id', targetUserId);
        } else {
          await supabase
            .from('follows')
            .insert({ follower_id: currentUser.id, following_id: targetUserId });
        }
      }

      setState((prev) => ({
        ...prev,
        follows: exists
          ? prev.follows.filter(
              (f) => !(f.follower_id === currentUser.id && f.following_id === targetUserId),
            )
          : [
              ...prev.follows,
              {
                follower_id: currentUser.id,
                following_id: targetUserId,
                created_at: new Date().toISOString(),
              },
            ],
      }));
    },
    [currentUser, state.follows, isDemoMode],
  );

  const rsvpEvent = useCallback(
    async (eventId: string, status: EventRsvpStatus) => {
      if (!currentUser) return;
      if (!isDemoMode && supabase) {
        await supabase.from('event_rsvps').upsert({
          event_id: eventId,
          player_id: currentUser.id,
          status,
        });
      }

      setState((prev) => {
        const filtered = prev.eventRsvps.filter(
          (r) => !(r.event_id === eventId && r.player_id === currentUser.id),
        );
        return {
          ...prev,
          eventRsvps: [...filtered, { event_id: eventId, player_id: currentUser.id, status }],
        };
      });
    },
    [currentUser, isDemoMode],
  );

  const markNotificationRead = useCallback(
    async (notificationId: string) => {
      if (!isDemoMode && supabase) {
        await supabase.from('notifications').update({ read: true }).eq('id', notificationId);
      }
      setState((prev) => ({
        ...prev,
        notifications: prev.notifications.map((n) =>
          n.id === notificationId ? { ...n, read: true } : n,
        ),
      }));
    },
    [isDemoMode],
  );

  const markAllNotificationsRead = useCallback(async () => {
    if (!currentUser) return;
    if (!isDemoMode && supabase) {
      await supabase
        .from('notifications')
        .update({ read: true })
        .eq('user_id', currentUser.id)
        .eq('read', false);
    }
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) =>
        n.user_id === currentUser.id ? { ...n, read: true } : n,
      ),
    }));
  }, [currentUser, isDemoMode]);

  const updateProfile = useCallback(
    async (patch: Partial<Profile>) => {
      if (!currentUser) return;
      if (!isDemoMode && supabase) {
        await supabase.from('profiles').update(patch).eq('id', currentUser.id);
      }
      setState((prev) => ({
        ...prev,
        profiles: prev.profiles.map((p) => (p.id === currentUser.id ? { ...p, ...patch } : p)),
      }));
    },
    [currentUser, isDemoMode],
  );

  const updatePrivacySettings = useCallback(
    async (privacy: PrivacySettings) => {
      await updateProfile({ privacy_settings: privacy });
    },
    [updateProfile],
  );

  const updatePinnedAchievements = useCallback(
    async (achievementIds: string[]) => {
      await updateProfile({ pinned_achievements: achievementIds.slice(0, 4) });
    },
    [updateProfile],
  );

  const createSeason = useCallback(
    async (input: CreateSeasonInput): Promise<Season> => {
      const compType: CompetitionType = input.competition_type ?? 'league';
      const newSeason: Season = {
        id: uid(compType === 'tournament' ? 'tourn' : 'season'),
        league_id: state.league.id,
        name: input.name.trim(),
        format: input.format,
        competition_type: compType,
        tournament_format: compType === 'tournament' ? input.tournament_format ?? 'knockout' : null,
        status: 'registration' as SeasonStatus,
        start_date: input.start_date,
        end_date: input.end_date,
        total_rounds: input.total_rounds,
        current_round: 1,
        games_per_match: input.games_per_match,
        scoring_mode: input.scoring_mode,
        handicap_basis: input.handicap_basis,
        handicap_percent: input.handicap_percent,
        points_mode: input.points_mode ?? 'match_total',
        points_config: input.points_config ?? DEFAULT_POINTS_CONFIG,
        bonus_rules: input.bonus_rules ?? DEFAULT_BONUS_RULES,
        entry_fee_cents: input.entry_fee_cents,
        currency: input.currency || 'NZD',
        prize_pool_notes: input.prize_pool_notes,
        description: input.description,
        created_at: new Date().toISOString(),
      };

      if (!isDemoMode && supabase) {
        const { data, error } = await supabase
          .from('seasons')
          .insert({
            league_id: newSeason.league_id,
            name: newSeason.name,
            format: newSeason.format,
            competition_type: newSeason.competition_type,
            tournament_format: newSeason.tournament_format,
            status: newSeason.status,
            start_date: newSeason.start_date,
            end_date: newSeason.end_date,
            total_rounds: newSeason.total_rounds,
            current_round: 1,
            games_per_match: newSeason.games_per_match,
            scoring_mode: newSeason.scoring_mode,
            handicap_basis: newSeason.handicap_basis,
            handicap_percent: newSeason.handicap_percent,
            points_mode: newSeason.points_mode,
            points_config: newSeason.points_config,
            bonus_rules: newSeason.bonus_rules,
            entry_fee_cents: newSeason.entry_fee_cents,
            currency: newSeason.currency,
            prize_pool_notes: newSeason.prize_pool_notes,
            description: newSeason.description,
          })
          .select()
          .single();
        if (error) throw error;
        newSeason.id = data.id;
      }

      setState((prev) => ({ ...prev, seasons: [newSeason, ...prev.seasons] }));
      return newSeason;
    },
    [state.league.id, isDemoMode],
  );

  const updateSeason = useCallback(
    async (seasonId: string, patch: Partial<Season>) => {
      if (!isDemoMode && supabase) {
        await supabase.from('seasons').update(patch).eq('id', seasonId);
      }
      setState((prev) => ({
        ...prev,
        seasons: prev.seasons.map((s) => (s.id === seasonId ? { ...s, ...patch } : s)),
      }));
    },
    [isDemoMode],
  );

  const generateSeasonSchedule = useCallback(
    async (seasonId: string): Promise<{ createdCount: number; error?: string }> => {
      const season = state.seasons.find((s) => s.id === seasonId);
      if (!season) return { createdCount: 0, error: 'Competition not found' };

      const seasonTeams = state.teams.filter((t) => t.season_id === seasonId);
      if (seasonTeams.length < 2) {
        return { createdCount: 0, error: 'Need at least 2 players/teams before generating a draw.' };
      }

      let createdMatches: Match[] = [];

      if (season.competition_type === 'tournament' && season.tournament_format === 'knockout') {
        createdMatches = generateKnockoutBracket(
          seasonId,
          seasonTeams.map((t) => t.id),
          `${season.start_date}T19:00:00Z`,
          uid,
        );
        if (!isDemoMode && supabase) {
          await supabase.from('matches').delete().eq('season_id', seasonId).eq('status', 'scheduled');
          const { error } = await supabase.from('matches').insert(createdMatches);
          if (error) return { createdCount: 0, error: error.message };
          await supabase.from('seasons').update({ status: 'active' }).eq('id', seasonId);
        }
      } else {
        const generated = generateRoundRobinMatches(
          seasonId,
          seasonTeams.map((t) => t.id),
          `${season.start_date}T19:00:00Z`,
          season.total_rounds,
        );
        createdMatches = generated.map((m) => ({ ...m, id: uid('m') }));

        if (!isDemoMode && supabase) {
          await supabase.from('matches').delete().eq('season_id', seasonId).eq('status', 'scheduled');
          const { data, error } = await supabase.from('matches').insert(generated).select();
          if (error) return { createdCount: 0, error: error.message };
          createdMatches = data as Match[];
          await supabase.from('seasons').update({ status: 'active' }).eq('id', seasonId);
        }
      }

      setState((prev) => ({
        ...prev,
        matches: [
          ...prev.matches.filter((m) => !(m.season_id === seasonId && m.status === 'scheduled')),
          ...createdMatches,
        ],
        seasons: prev.seasons.map((s) => (s.id === seasonId ? { ...s, status: 'active' } : s)),
      }));

      return { createdCount: createdMatches.length };
    },
    [state.seasons, state.teams, isDemoMode],
  );

  const generateStepladder = useCallback(
    async (seasonId: string): Promise<{ createdCount: number; error?: string }> => {
      const season = state.seasons.find((s) => s.id === seasonId);
      if (!season) return { createdCount: 0, error: 'Tournament not found' };
      const leaderboard = computeShootoutLeaderboard(
        season,
        state.teams,
        state.seasonEntries,
        state.games,
      );
      if (leaderboard.length < 2) {
        return { createdCount: 0, error: 'Need at least 2 seeded players for Stepladder Finals.' };
      }

      const topIds = leaderboard.slice(0, 4).map((e) => e.team.id);
      const stepladder = generateStepladderMatches(
        seasonId,
        topIds,
        `${season.end_date}T18:30:00Z`,
        uid,
      );

      if (!isDemoMode && supabase) {
        const { error } = await supabase.from('matches').insert(stepladder);
        if (error) return { createdCount: 0, error: error.message };
      }

      setState((prev) => ({
        ...prev,
        matches: [...prev.matches, ...stepladder],
      }));
      return { createdCount: stepladder.length };
    },
    [state.seasons, state.teams, state.seasonEntries, state.games, isDemoMode],
  );

  const updateMatchPairing = useCallback(
    async (matchId: string, homeTeamId: string, awayTeamId: string) => {
      if (!isDemoMode && supabase) {
        await supabase
          .from('matches')
          .update({ home_team_id: homeTeamId, away_team_id: awayTeamId })
          .eq('id', matchId);
      }
      setState((prev) => ({
        ...prev,
        matches: prev.matches.map((m) =>
          m.id === matchId ? { ...m, home_team_id: homeTeamId, away_team_id: awayTeamId } : m,
        ),
      }));
    },
    [isDemoMode],
  );

  const hypeMatchToFeed = useCallback(
    async (matchId: string, label?: string) => {
      if (!currentUser) return;
      const match = state.matches.find((m) => m.id === matchId);
      if (!match) return;
      const season = state.seasons.find((s) => s.id === match.season_id);
      const homeName = state.teams.find((t) => t.id === match.home_team_id)?.name ?? 'Home';
      const awayName = state.teams.find((t) => t.id === match.away_team_id)?.name ?? 'Away';
      const hypeLabel =
        label?.trim() ||
        match.bracket_round ||
        `Round ${match.round_number} Featured Matchup`;

      const postContent = `🔥 ${hypeLabel} in ${season?.name ?? 'High-Rollers'}: ${homeName} vs ${awayName}!${match.scheduled_at ? ` Rolling ${new Date(match.scheduled_at).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })} at ${match.alley_name ?? 'Metro Lanes'}.` : ''} Tap "I'll Be Watching" to cheer them on!`;

      if (!isDemoMode && supabase) {
        await supabase
          .from('matches')
          .update({ is_hyped: true, hype_label: hypeLabel })
          .eq('id', matchId);
      }

      setState((prev) => ({
        ...prev,
        matches: prev.matches.map((m) =>
          m.id === matchId ? { ...m, is_hyped: true, hype_label: hypeLabel } : m,
        ),
      }));

      await createFeedPost({
        post_type: 'hype_match',
        content: postContent,
        hype_label: hypeLabel,
        related_match_id: matchId,
      });

      const allRecipients = state.profiles
        .filter((p) => p.id !== currentUser.id && p.is_active !== false)
        .map((p) => p.id);

      await pushNotifications(
        allRecipients.map((uidTarget) => ({
          id: uid('n'),
          user_id: uidTarget,
          type: 'announcement',
          title: `🔥 Featured Match: ${homeName} vs ${awayName}`,
          body: `${hypeLabel} — check the Alley Feed & cheer them on!`,
          link_to: '/feed',
          read: false,
          created_at: new Date().toISOString(),
        })),
      );
      maybeBrowserNotify(`Featured Match: ${homeName} vs ${awayName}`, hypeLabel);
    },
    [currentUser, state.matches, state.seasons, state.teams, state.profiles, isDemoMode, createFeedPost, pushNotifications],
  );

  const adminOverrideMatchScore = useCallback(
    async (
      matchId: string,
      homePins: number,
      awayPins: number,
      homePoints: number,
      awayPoints: number,
    ) => {
      if (!currentUser) return;
      const target = state.matches.find((m) => m.id === matchId);
      if (!target) return;

      const winnerId =
        homePins > awayPins
          ? target.home_team_id
          : awayPins > homePins
            ? target.away_team_id
            : null;
      const nowIso = new Date().toISOString();

      if (!isDemoMode && supabase) {
        await supabase
          .from('matches')
          .update({
            status: 'completed',
            score_status: 'confirmed',
            confirmed_by: currentUser.id,
            confirmed_at: nowIso,
            home_total_pins: homePins,
            away_total_pins: awayPins,
            home_points: homePoints,
            away_points: awayPoints,
            winner_team_id: winnerId,
            completed_at: target.completed_at ?? nowIso,
          })
          .eq('id', matchId);
      }

      setState((prev) => {
        const updatedMatch: Match = {
          ...target,
          status: 'completed',
          score_status: 'confirmed',
          confirmed_by: currentUser.id,
          confirmed_at: nowIso,
          home_total_pins: homePins,
          away_total_pins: awayPins,
          home_points: homePoints,
          away_points: awayPoints,
          winner_team_id: winnerId,
          completed_at: target.completed_at ?? nowIso,
        };
        let nextMatches = prev.matches.map((m) => (m.id === matchId ? updatedMatch : m));
        if (updatedMatch.next_match_id && updatedMatch.winner_team_id) {
          nextMatches = advanceKnockoutWinner(nextMatches, updatedMatch);
        }
        return {
          ...prev,
          matches: nextMatches,
        };
      });
    },
    [currentUser, state.matches, isDemoMode],
  );

  const updateEntryPayment = useCallback(
    async (entryId: string, paymentStatus: PaymentStatus, note?: string) => {
      const paid_at = paymentStatus === 'paid' ? new Date().toISOString() : null;
      if (!isDemoMode && supabase) {
        await supabase
          .from('season_entries')
          .update({ payment_status: paymentStatus, paid_at, payment_note: note ?? null })
          .eq('id', entryId);
      }
      setState((prev) => ({
        ...prev,
        seasonEntries: prev.seasonEntries.map((e) =>
          e.id === entryId
            ? { ...e, payment_status: paymentStatus, paid_at, payment_note: note ?? e.payment_note }
            : e,
        ),
      }));
    },
    [isDemoMode],
  );

  const toggleAdminRole = useCallback(
    async (profileId: string) => {
      const target = state.profiles.find((p) => p.id === profileId);
      if (!target) return;
      const nextRole = target.role === 'admin' ? 'player' : 'admin';
      if (!isDemoMode && supabase) {
        await supabase.from('profiles').update({ role: nextRole }).eq('id', profileId);
      }
      setState((prev) => ({
        ...prev,
        profiles: prev.profiles.map((p) => (p.id === profileId ? { ...p, role: nextRole } : p)),
      }));
    },
    [state.profiles, isDemoMode],
  );

  const createClubInvite = useCallback(
    async (email?: string): Promise<ClubInvite> => {
      if (!currentUser) throw new Error('Sign in required');
      const invite: ClubInvite = {
        id: uid('inv'),
        code: makeClubInviteCode(),
        email: email?.trim() || null,
        invited_by: currentUser.id,
        status: 'pending',
        created_at: new Date().toISOString(),
      };

      if (!isDemoMode && supabase) {
        const { data, error } = await supabase
          .from('club_invites')
          .insert({
            code: invite.code,
            email: invite.email,
            invited_by: invite.invited_by,
            status: 'pending',
          })
          .select()
          .single();
        if (error) throw error;
        invite.id = data.id;
      }

      setState((prev) => ({
        ...prev,
        clubInvites: [invite, ...prev.clubInvites],
      }));
      return invite;
    },
    [currentUser, isDemoMode],
  );

  const revokeClubInvite = useCallback(
    async (inviteId: string) => {
      if (!isDemoMode && supabase) {
        await supabase.from('club_invites').update({ status: 'revoked' }).eq('id', inviteId);
      }
      setState((prev) => ({
        ...prev,
        clubInvites: prev.clubInvites.map((inv) =>
          inv.id === inviteId ? { ...inv, status: 'revoked' } : inv,
        ),
      }));
    },
    [isDemoMode],
  );

  const inviteUserByEmail = useCallback(
    async (email: string, displayName?: string): Promise<{ ok: boolean; error?: string }> => {
      const cleanEmail = email.trim();
      if (!cleanEmail) return { ok: false, error: 'Email is required.' };

      if (!isDemoMode && supabase) {
        const { data, error } = await supabase.functions.invoke('admin-users', {
          body: {
            action: 'invite_email',
            email: cleanEmail,
            displayName,
            redirectTo: window.location.origin,
          },
        });
        if (error) {
          return {
            ok: false,
            error: await extractEdgeFunctionError(error, 'Could not send invite.'),
          };
        }
        if (data?.error) return { ok: false, error: data.error };

        await fetchSupabaseState();
        return { ok: true };
      }

      // Demo mode: create invite + provisional member
      await createClubInvite(cleanEmail);
      const newProfile: Profile = {
        id: uid('u'),
        email: cleanEmail,
        display_name: displayName?.trim() || cleanEmail.split('@')[0],
        role: 'player',
        handedness: 'right',
        home_alley: 'Metro Lanes',
        is_active: true,
        created_at: new Date().toISOString(),
      };
      setState((prev) => ({
        ...prev,
        profiles: prev.profiles.some((p) => p.email.toLowerCase() === cleanEmail.toLowerCase())
          ? prev.profiles
          : [...prev.profiles, newProfile],
      }));
      return { ok: true };
    },
    [isDemoMode, createClubInvite, currentUser, fetchSupabaseState],
  );

  const deleteUser = useCallback(
    async (userId: string): Promise<{ ok: boolean; error?: string }> => {
      if (!currentUser) return { ok: false, error: 'Not signed in' };
      if (userId === currentUser.id) {
        return { ok: false, error: 'You cannot delete your own active account.' };
      }

      if (!isDemoMode && supabase) {
        const { data, error } = await supabase.functions.invoke('admin-users', {
          body: { action: 'delete_user', userId },
        });
        if (error) {
          return {
            ok: false,
            error: await extractEdgeFunctionError(error, 'Could not delete user.'),
          };
        }
        if (data?.error) return { ok: false, error: data.error };
      }

      setState((prev) => ({
        ...prev,
        profiles: prev.profiles.filter((p) => p.id !== userId),
        seasonEntries: prev.seasonEntries.filter((e) => e.player_id !== userId),
        follows: prev.follows.filter(
          (f) => f.follower_id !== userId && f.following_id !== userId,
        ),
      }));
      return { ok: true };
    },
    [currentUser, isDemoMode],
  );

  const createAnnouncement = useCallback(
    async (input: {
      season_id?: string | null;
      title: string;
      body: string;
      pinned: boolean;
      priority: 'normal' | 'important';
    }) => {
      if (!currentUser) return;
      const item: Announcement = {
        id: uid('ann'),
        season_id: input.season_id ?? null,
        author_id: currentUser.id,
        title: input.title.trim(),
        body: input.body.trim(),
        pinned: input.pinned,
        priority: input.priority,
        created_at: new Date().toISOString(),
      };

      if (!isDemoMode && supabase) {
        const { data, error } = await supabase
          .from('announcements')
          .insert({
            season_id: item.season_id,
            author_id: item.author_id,
            title: item.title,
            body: item.body,
            pinned: item.pinned,
            priority: item.priority,
          })
          .select()
          .single();
        if (error) throw error;
        item.id = data.id;
      }

      const recipientIds = item.season_id
        ? Array.from(
            new Set(
              state.seasonEntries
                .filter((e) => e.season_id === item.season_id && e.player_id !== currentUser.id)
                .map((e) => e.player_id),
            ),
          )
        : state.profiles.filter((p) => p.id !== currentUser.id).map((p) => p.id);

      const broadcastNotifs: AppNotification[] = recipientIds.map((uidTarget) => ({
        id: uid('n'),
        user_id: uidTarget,
        type: 'announcement',
        title: item.title,
        body: item.body.slice(0, 110),
        link_to: '/',
        read: false,
        created_at: new Date().toISOString(),
      }));

      setState((prev) => ({
        ...prev,
        announcements: [item, ...prev.announcements],
        notifications: [...broadcastNotifs, ...prev.notifications],
      }));
      maybeBrowserNotify(item.title, item.body.slice(0, 110));
    },
    [currentUser, state.profiles, state.seasonEntries, isDemoMode],
  );

  const deleteAnnouncement = useCallback(
    async (announcementId: string) => {
      if (!isDemoMode && supabase) {
        await supabase.from('announcements').delete().eq('id', announcementId);
      }
      setState((prev) => ({
        ...prev,
        announcements: prev.announcements.filter((a) => a.id !== announcementId),
      }));
    },
    [isDemoMode],
  );

  const createEvent = useCallback(
    async (input: {
      season_id?: string | null;
      title: string;
      description?: string;
      event_type: EventType;
      location: string;
      starts_at: string;
      ends_at?: string;
    }) => {
      if (!currentUser) return;
      const item: LeagueEvent = {
        id: uid('ev'),
        season_id: input.season_id ?? null,
        title: input.title.trim(),
        description: input.description?.trim(),
        event_type: input.event_type,
        location: input.location.trim(),
        starts_at: input.starts_at,
        ends_at: input.ends_at,
        created_by: currentUser.id,
        created_at: new Date().toISOString(),
      };

      if (!isDemoMode && supabase) {
        const { data, error } = await supabase
          .from('events')
          .insert({
            season_id: item.season_id,
            title: item.title,
            description: item.description,
            event_type: item.event_type,
            location: item.location,
            starts_at: item.starts_at,
            ends_at: item.ends_at,
            created_by: item.created_by,
          })
          .select()
          .single();
        if (error) throw error;
        item.id = data.id;
      }

      const recipientIds = item.season_id
        ? Array.from(
            new Set(
              state.seasonEntries
                .filter((e) => e.season_id === item.season_id && e.player_id !== currentUser.id)
                .map((e) => e.player_id),
            ),
          )
        : state.profiles.filter((p) => p.id !== currentUser.id).map((p) => p.id);

      const broadcastNotifs: AppNotification[] = recipientIds.map((uidTarget) => ({
        id: uid('n'),
        user_id: uidTarget,
        type: 'event',
        title: `New Event: ${item.title}`,
        body: `${item.location} • ${new Date(item.starts_at).toLocaleDateString()}`,
        link_to: '/',
        read: false,
        created_at: new Date().toISOString(),
      }));

      setState((prev) => ({
        ...prev,
        events: [...prev.events, item],
        notifications: [...broadcastNotifs, ...prev.notifications],
      }));
    },
    [currentUser, state.profiles, state.seasonEntries, isDemoMode],
  );

  const deleteEvent = useCallback(
    async (eventId: string) => {
      if (!isDemoMode && supabase) {
        await supabase.from('events').delete().eq('id', eventId);
      }
      setState((prev) => ({
        ...prev,
        events: prev.events.filter((e) => e.id !== eventId),
        eventRsvps: prev.eventRsvps.filter((r) => r.event_id !== eventId),
      }));
    },
    [isDemoMode],
  );

  const adminAddPlayerToSeason = useCallback(
    async (seasonId: string, playerId: string) => {
      const season = state.seasons.find((s) => s.id === seasonId);
      const player = state.profiles.find((p) => p.id === playerId);
      if (!season || !player) return;

      const exists = state.seasonEntries.some(
        (e) => e.season_id === seasonId && e.player_id === playerId,
      );
      if (exists) return;

      let teamId: string | null = null;
      const newTeam =
        season.format === 'singles'
          ? {
              id: uid('t'),
              season_id: seasonId,
              name: player.display_name,
              captain_id: player.id,
              invite_code: makeInviteCode(),
              is_looking_for_partner: false,
              created_at: new Date().toISOString(),
            }
          : null;

      if (newTeam) teamId = newTeam.id;

      const newEntry = {
        id: uid('se'),
        season_id: seasonId,
        player_id: playerId,
        team_id: teamId,
        payment_status: (season.entry_fee_cents === 0 ? 'waived' : 'unpaid') as PaymentStatus,
        entered_at: new Date().toISOString(),
      };

      if (!isDemoMode && supabase) {
        if (newTeam) {
          const { data: tData, error: tErr } = await supabase
            .from('teams')
            .insert({
              season_id: seasonId,
              name: newTeam.name,
              captain_id: newTeam.captain_id,
              invite_code: newTeam.invite_code,
              is_looking_for_partner: false,
            })
            .select()
            .single();
          if (tErr) throw tErr;
          newTeam.id = tData.id;
          newEntry.team_id = tData.id;
        }
        const { data: eData, error: eErr } = await supabase
          .from('season_entries')
          .insert({
            season_id: seasonId,
            player_id: playerId,
            team_id: newEntry.team_id,
            payment_status: newEntry.payment_status,
          })
          .select()
          .single();
        if (eErr) throw eErr;
        newEntry.id = eData.id;
      }

      setState((prev) => ({
        ...prev,
        teams: newTeam ? [...prev.teams, newTeam] : prev.teams,
        seasonEntries: [...prev.seasonEntries, newEntry],
      }));
    },
    [state.seasons, state.profiles, state.seasonEntries, isDemoMode],
  );

  const removeSeasonEntry = useCallback(
    async (entryId: string) => {
      if (!isDemoMode && supabase) {
        await supabase.from('season_entries').delete().eq('id', entryId);
      }
      setState((prev) => ({
        ...prev,
        seasonEntries: prev.seasonEntries.filter((e) => e.id !== entryId),
      }));
    },
    [isDemoMode],
  );

  const value: AppDataContextValue = {
    state,
    currentUser,
    isDemoMode,
    loading,
    authError,
    clearAuthError,
    needsPasswordSetup,
    completePasswordSetup,
    switchDemoUser,
    resetDemoData,
    checkClubInvite,
    signIn,
    signUp,
    signOut,
    getProfile,
    logGame,
    enterSeason,
    createTeam,
    joinTeam,
    toggleLookingForPartner,
    bookGame,
    updateBookingStatus,
    respondBooking,
    proposeMatchTime,
    voteMatchProposal,
    confirmMatchProposal,
    declineMatchProposal,
    confirmMatchScores,
    disputeMatchScores,
    createChallenge,
    respondChallenge,
    counterChallenge,
    completeChallenge,
    confirmChallengeScores,
    disputeChallengeScores,
    markCalendarAdded,
    isCalendarAdded,
    createFeedPost,
    toggleLike,
    setFeedReaction,
    togglePlanRsvp,
    addComment,
    toggleFollow,
    rsvpEvent,
    markNotificationRead,
    markAllNotificationsRead,
    updateProfile,
    updatePrivacySettings,
    updatePinnedAchievements,
    createSeason,
    updateSeason,
    generateSeasonSchedule,
    generateStepladder,
    updateMatchPairing,
    hypeMatchToFeed,
    adminOverrideMatchScore,
    updateEntryPayment,
    toggleAdminRole,
    createClubInvite,
    revokeClubInvite,
    inviteUserByEmail,
    deleteUser,
    createAnnouncement,
    deleteAnnouncement,
    createEvent,
    deleteEvent,
    adminAddPlayerToSeason,
    removeSeasonEntry,
    uploadMediaFile,
  };

  return <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>;
};

export function useAppData(): AppDataContextValue {
  const ctx = useContext(AppDataContext);
  if (!ctx) throw new Error('useAppData must be used inside AppDataProvider');
  return ctx;
}
