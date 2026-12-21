export type UserRole = 'player' | 'admin';
export type Handedness = 'right' | 'left' | 'two_handed';
export type SeasonFormat = 'singles' | 'doubles';
export type SeasonStatus = 'registration' | 'active' | 'completed';
export type ScoringMode = 'scratch' | 'handicap';
export type CompetitionType = 'league' | 'tournament';
export type TournamentFormat = 'knockout' | 'shootout' | 'shootout_stepladder';
export type PointsMode = 'match_total' | 'per_game_series';
export type PaymentStatus = 'unpaid' | 'paid' | 'waived';
export type MatchStatus = 'scheduled' | 'booked' | 'in_progress' | 'completed';
export type ScoreConfirmationStatus = 'none' | 'pending_confirmation' | 'confirmed' | 'disputed';
export type ProposalStatus = 'pending' | 'accepted' | 'declined' | 'countered';
export type ChallengeFormat = '1v1' | '2v2' | 'casual';
export type ChallengeMode = 'competitive' | 'practice';
export type ChallengeStatus = 'pending' | 'accepted' | 'declined' | 'completed';
export type GameType = 'practice' | 'tournament' | 'challenge';
export type VerificationStatus = 'verified' | 'pending' | 'disputed';
export type BookingType = 'tournament_match' | 'casual';
export type BookingStatus = 'confirmed' | 'in_progress' | 'completed' | 'cancelled';
export type RsvpStatus = 'invited' | 'accepted' | 'declined';
export type ProposalVoteValue = 'yes' | 'no';
export type EventType = 'league_night' | 'finals' | 'social' | 'practice_session';
export type EventRsvpStatus = 'going' | 'maybe' | 'not_going';
export type FeedPostType =
  | 'photo'
  | 'video'
  | 'youtube'
  | 'score_share'
  | 'match_result'
  | 'high_game'
  | 'achievement'
  | 'open_plan'
  | 'hype_match'
  | 'announcement'
  | 'general';
export type ReactionType = 'strike' | 'turkey' | 'fire' | 'clutch' | 'gutter';
export type HandicapStatus = 'establishing' | 'established' | 'expiring_soon' | 'expired';
export type AchievementTier = 'bronze' | 'silver' | 'gold' | 'legend';
export type AchievementCategory = 'scoring' | 'streaks' | 'competitive' | 'social' | 'milestones';

export interface PrivacySettings {
  official_stats: boolean;
  practice_stats: boolean;
  game_history: boolean;
  achievements: boolean;
  leagues: boolean;
}

export interface PointsConfig {
  win: number;
  tie: number;
  loss: number;
  per_game_win: number;
  per_game_tie: number;
  series_bonus: number;
}

export type BonusRuleTrigger =
  | 'split_converted'
  | 'turkey'
  | 'hambone'
  | 'five_bagger'
  | 'clean_game'
  | 'game_200'
  | 'perfect_300'
  | 'custom';

export interface BonusRule {
  id: string;
  label: string;
  trigger: BonusRuleTrigger;
  points: number;
  enabled: boolean;
  description?: string;
}

export interface BonusAward {
  team_id: string;
  rule_id: string;
  label: string;
  points: number;
  count: number;
  player_id?: string;
}

export interface Profile {
  id: string;
  email: string;
  display_name: string;
  nickname?: string;
  avatar_url?: string;
  role: UserRole;
  handedness: Handedness;
  favorite_ball?: string;
  home_alley?: string;
  bio?: string;
  privacy_settings?: PrivacySettings;
  pinned_achievements?: string[];
  is_active?: boolean;
  created_at: string;
}

export interface Follow {
  follower_id: string;
  following_id: string;
  created_at: string;
}

export interface League {
  id: string;
  name: string;
  slug: string;
  description?: string;
  home_alley?: string;
  created_at: string;
}

export interface Season {
  id: string;
  league_id: string;
  name: string;
  format: SeasonFormat;
  competition_type?: CompetitionType;
  tournament_format?: TournamentFormat | null;
  status: SeasonStatus;
  start_date: string;
  end_date: string;
  total_rounds: number;
  current_round: number;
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
  created_at: string;
}

export interface Team {
  id: string;
  season_id: string;
  name: string;
  captain_id: string;
  invite_code: string;
  is_looking_for_partner: boolean;
  created_at: string;
}

export interface SeasonEntry {
  id: string;
  season_id: string;
  player_id: string;
  team_id: string | null;
  payment_status: PaymentStatus;
  paid_at?: string | null;
  payment_note?: string | null;
  entered_at: string;
}

export interface Match {
  id: string;
  season_id: string;
  round_number: number;
  home_team_id: string;
  away_team_id: string;
  scheduled_at?: string | null;
  alley_name?: string | null;
  lane_info?: string | null;
  status: MatchStatus;
  home_points: number;
  away_points: number;
  home_total_pins: number;
  away_total_pins: number;
  home_bonus_points?: number;
  away_bonus_points?: number;
  bonus_awards?: BonusAward[];
  winner_team_id?: string | null;
  score_status?: ScoreConfirmationStatus;
  submitted_by?: string | null;
  confirmed_by?: string | null;
  confirmed_at?: string | null;
  bracket_round?: string | null;
  bracket_slot?: number | null;
  next_match_id?: string | null;
  is_hyped?: boolean;
  hype_label?: string | null;
  completed_at?: string | null;
}

export interface MatchTimeProposal {
  id: string;
  match_id: string;
  proposed_by: string;
  proposed_at: string;
  alley_name: string;
  lane_info?: string | null;
  note?: string | null;
  is_confirmed: boolean;
  status?: ProposalStatus;
  counter_to_id?: string | null;
  created_at: string;
}

export interface MatchTimeVote {
  proposal_id: string;
  player_id: string;
  vote: ProposalVoteValue;
  updated_at: string;
}

export interface Challenge {
  id: string;
  challenger_id: string;
  opponent_id: string | null; // null = open club invite
  format: ChallengeFormat;
  challenge_mode?: ChallengeMode;
  counts_for_handicap?: boolean;
  games_count: number;
  stakes?: string;
  proposed_at: string;
  alley_name: string;
  lane_info?: string | null;
  notes?: string | null;
  status: ChallengeStatus;
  counter_proposed_at?: string | null;
  counter_alley_name?: string | null;
  counter_proposed_by?: string | null;
  score_status?: ScoreConfirmationStatus;
  submitted_by?: string | null;
  confirmed_by?: string | null;
  challenger_score?: number | null;
  opponent_score?: number | null;
  winner_id?: string | null;
  created_at: string;
}

export interface FrameInput {
  frameNumber: number; // 1..10
  rolls: string[]; // e.g. ['X'], ['7', '/'], ['8', '1'], ['X', 'X', '9']
}

export interface Game {
  id: string;
  player_id: string;
  game_type: GameType;
  season_id?: string | null;
  match_id?: string | null;
  challenge_id?: string | null;
  game_number: number;
  scratch_score: number;
  handicap_applied: number;
  total_score: number;
  strikes: number;
  spares: number;
  opens: number;
  splits_converted?: number;
  max_strike_streak?: number;
  is_clean_game?: boolean;
  is_official?: boolean;
  verification_status?: VerificationStatus;
  frames?: FrameInput[] | null;
  alley_name?: string;
  scoresheet_image_url?: string | null;
  ocr_parsed: boolean;
  played_at: string;
  notes?: string;
  created_at: string;
}

export interface BookingParticipant {
  booking_id: string;
  player_id: string;
  rsvp: RsvpStatus;
}

export interface Booking {
  id: string;
  created_by: string;
  title: string;
  booking_type: BookingType;
  match_id?: string | null;
  alley_name: string;
  lane_number?: string;
  scheduled_at: string;
  status: BookingStatus;
  notes?: string;
  created_at: string;
}

export interface FeedPost {
  id: string;
  author_id: string;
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
  created_at: string;
}

export interface FeedLike {
  post_id: string;
  player_id: string;
}

export interface FeedReaction {
  post_id: string;
  player_id: string;
  reaction: ReactionType;
  created_at: string;
}

export interface FeedPlanRsvp {
  post_id: string;
  player_id: string;
  created_at: string;
}

export interface FeedComment {
  id: string;
  post_id: string;
  author_id: string;
  content: string;
  created_at: string;
}

export interface Announcement {
  id: string;
  season_id?: string | null;
  author_id: string;
  title: string;
  body: string;
  pinned: boolean;
  priority: 'normal' | 'important';
  created_at: string;
}

export interface LeagueEvent {
  id: string;
  season_id?: string | null;
  title: string;
  description?: string;
  event_type: EventType;
  location: string;
  starts_at: string;
  ends_at?: string;
  created_by: string;
  created_at: string;
}

export interface EventRsvp {
  event_id: string;
  player_id: string;
  status: EventRsvpStatus;
}

export interface AppNotification {
  id: string;
  user_id: string;
  type:
    | 'match'
    | 'challenge'
    | 'booking'
    | 'announcement'
    | 'event'
    | 'fee'
    | 'score'
    | 'social'
    | 'mention'
    | 'achievement';
  title: string;
  body: string;
  link_to?: string;
  read: boolean;
  created_at: string;
}

export interface ClubInvite {
  id: string;
  code: string;
  email?: string | null;
  invited_by: string;
  status: 'pending' | 'accepted' | 'revoked';
  accepted_by?: string | null;
  created_at: string;
}

export interface CalendarExport {
  user_id: string;
  entity_type: 'match' | 'challenge' | 'booking' | 'event' | 'open_plan';
  entity_id: string;
  provider: 'google' | 'outlook' | 'ics';
  exported_at: string;
}

export interface ScannedBowlerRow {
  playerName: string;
  scratchScore: number;
  strikes: number;
  spares: number;
  opens: number;
  confidence: number;
  frames: FrameInput[];
}

export interface ScanResult {
  alleyName?: string | null;
  playedDate?: string | null;
  bowlers: ScannedBowlerRow[];
}

export interface TeamStanding {
  rank: number;
  team: Team;
  memberIds: string[];
  played: number;
  wins: number;
  losses: number;
  ties: number;
  points: number;
  bonusPoints: number;
  totalPins: number;
  average: number;
  highGame: number;
}

export interface ShootoutEntry {
  rank: number;
  team: Team;
  memberIds: string[];
  gamesPlayed: number;
  scratchTotal: number;
  handicapTotal: number;
  totalPins: number;
  highGame: number;
}

export interface PlayerSeasonStatus {
  season: Season;
  entry: SeasonEntry | null;
  team: Team | null;
  standing: TeamStanding | null;
  totalTeams: number;
  progressPct: number;
  isBehind: boolean;
  overdueMatches: Match[];
  currentRoundMatch: Match | null;
  currentRoundResult: 'win' | 'loss' | 'tie' | 'pending' | null;
}

export interface PlayerStats {
  totalGames: number;
  officialGamesCount: number;
  practiceGamesCount: number;
  officialAverage: number;
  handicapAverage: number;
  overallAverage: number;
  tournamentAverage: number;
  practiceAverage: number;
  highGame: number;
  highSeries: number;
  strikePct: number;
  sparePct: number;
  recentTrendDelta: number; // last 5 vs official (or overall)
  currentHandicap: number;
  handicapStatus: HandicapStatus;
  ratedMatchesInCycle: number;
  matchesNeededForHandicap: number;
  lastRatedMatchAt: string | null;
  daysSinceLastRatedMatch: number | null;
  daysUntilHandicapReset: number | null;
}

export interface AchievementDefinition {
  id: string;
  title: string;
  description: string;
  emoji: string;
  tier: AchievementTier;
  category: AchievementCategory;
}

export interface UnlockedAchievement extends AchievementDefinition {
  unlocked: boolean;
  progress: number; // 0..100
  progressLabel: string;
}

export interface HeadToHeadSummary {
  wins: number;
  losses: number;
  ties: number;
  totalMeetings: number;
  avgPinMargin: number;
  lastPlayedAt: string | null;
}

export interface MatchupWarning {
  severity: 'error' | 'warning';
  code:
    | 'same_team'
    | 'double_booked'
    | 'displaced_team_bye'
    | 'repeat_opponent_skew'
    | 'already_scored'
    | 'uneven_matches';
  message: string;
}

export interface NextMoveAction {
  id: string;
  priority: number; // 1 = highest
  kind:
    | 'confirm_match_score'
    | 'confirm_challenge_score'
    | 'respond_proposal'
    | 'respond_invite'
    | 'schedule_overdue'
    | 'schedule_current_round'
    | 'handicap_expiring'
    | 'handicap_expired'
    | 'add_to_calendar';
  title: string;
  subtitle: string;
  ctaLabel: string;
  linkTo: string;
  badgeText?: string;
  entityType?: 'match' | 'challenge' | 'proposal' | 'open_plan';
  entityId?: string;
  seasonId?: string;
  calendarEvent?: {
    title: string;
    description?: string;
    location?: string;
    startsAtIso: string;
  };
}

export interface CompetitionAward {
  id: string;
  title: string;
  emoji: string;
  subtitle: string;
  recipientTeamId?: string;
  recipientPlayerIds: string[];
  metricLabel: string;
}

export interface AppState {
  league: League;
  profiles: Profile[];
  follows: Follow[];
  seasons: Season[];
  teams: Team[];
  seasonEntries: SeasonEntry[];
  matches: Match[];
  matchTimeProposals: MatchTimeProposal[];
  matchTimeVotes: MatchTimeVote[];
  challenges: Challenge[];
  games: Game[];
  bookings: Booking[];
  bookingParticipants: BookingParticipant[];
  feedPosts: FeedPost[];
  feedLikes: FeedLike[];
  feedReactions: FeedReaction[];
  feedPlanRsvps: FeedPlanRsvp[];
  feedComments: FeedComment[];
  announcements: Announcement[];
  events: LeagueEvent[];
  eventRsvps: EventRsvp[];
  notifications: AppNotification[];
  clubInvites: ClubInvite[];
  calendarExports: CalendarExport[];
}
