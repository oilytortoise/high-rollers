import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Calendar,
  Camera,
  CheckCircle2,
  Flame,
  MapPin,
  Megaphone,
  Play,
  ShieldCheck,
  Sparkles,
  Swords,
  TrendingDown,
  TrendingUp,
  Trophy,
  Users,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAppData } from '@/context/AppDataContext';
import {
  computePlayerSeasonStatus,
  computePlayerStats,
  computeStandings,
  isOfficialGame,
} from '@/lib/bowling';
import { computeNextMoves } from '@/lib/nextMoves';
import { AddToCalendarButton } from '@/components/AddToCalendarButton';
import { Avatar } from '@/components/Avatar';
import { BowlerLink } from '@/components/BowlerLink';
import { InviteMatchModal } from '@/components/InviteMatchModal';
import type { ChallengeMode, EventRsvpStatus } from '@/types/database';

function getPodiumMedal(rank: number): string {
  if (rank === 1) return '🥇';
  if (rank === 2) return '🥈';
  if (rank === 3) return '🥉';
  return '🎳';
}

export const HomePage: React.FC = () => {
  const {
    state,
    currentUser,
    getProfile,
    rsvpEvent,
    updateBookingStatus,
    confirmMatchScores,
    confirmChallengeScores,
    togglePlanRsvp,
  } = useAppData();

  const [trendFilter, setTrendFilter] = useState<'official' | 'practice' | 'all'>('official');
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteMode, setInviteMode] = useState<ChallengeMode>('competitive');

  const activeSeason =
    state.seasons.find((s) => s.status === 'active') ??
    state.seasons.find((s) => s.status === 'registration') ??
    state.seasons[0] ??
    null;

  const nextMoves = useMemo(
    () => (currentUser ? computeNextMoves(currentUser.id, state) : []),
    [currentUser, state],
  );

  // All competitions the player is entered in (active first, then registration, then completed)
  const myCompetitions = useMemo(() => {
    if (!currentUser) return [];
    const enteredIds = new Set(
      state.seasonEntries.filter((e) => e.player_id === currentUser.id).map((e) => e.season_id),
    );
    return state.seasons
      .filter((s) => enteredIds.has(s.id) && s.status !== 'completed')
      .map((season) => {
        const standings = computeStandings(
          season,
          state.teams,
          state.seasonEntries,
          state.matches,
          state.games,
        );
        const status = computePlayerSeasonStatus(
          currentUser.id,
          season,
          state.teams,
          state.seasonEntries,
          state.matches,
          standings,
        );
        return { season, standings, status };
      });
  }, [currentUser, state.seasonEntries, state.seasons, state.teams, state.matches, state.games]);

  const stats = useMemo(
    () =>
      currentUser
        ? computePlayerStats(currentUser.id, state.games, activeSeason, state.challenges)
        : null,
    [currentUser, state.games, activeSeason, state.challenges],
  );

  // Today's games (booked or in_progress today)
  const todayStr = new Date().toISOString().slice(0, 10);
  const todaysBookings = useMemo(() => {
    if (!currentUser) return [];
    return state.bookings
      .filter((b) => {
        if (b.status === 'cancelled') return false;
        const isToday = b.scheduled_at.slice(0, 10) === todayStr;
        const isLive = b.status === 'in_progress';
        const involved =
          b.created_by === currentUser.id ||
          state.bookingParticipants.some(
            (bp) => bp.booking_id === b.id && bp.player_id === currentUser.id,
          );
        return (isToday || isLive) && involved;
      })
      .sort((a, b) => new Date(a.scheduled_at).getTime() - new Date(b.scheduled_at).getTime());
  }, [state.bookings, state.bookingParticipants, currentUser, todayStr]);

  // Personal chart data
  const chartData = useMemo(() => {
    if (!currentUser) return [];
    return state.games
      .filter((g) => {
        if (g.player_id !== currentUser.id) return false;
        if (trendFilter === 'official') return isOfficialGame(g);
        if (trendFilter === 'practice') return g.game_type === 'practice';
        return true;
      })
      .sort((a, b) => new Date(a.played_at).getTime() - new Date(b.played_at).getTime())
      .slice(-12)
      .map((g) => ({
        date: new Date(g.played_at).toLocaleDateString([], { month: 'short', day: 'numeric' }),
        score: g.scratch_score,
        type: g.game_type,
      }));
  }, [state.games, currentUser, trendFilter]);

  const followingIds = useMemo(
    () =>
      new Set(
        state.follows
          .filter((f) => f.follower_id === currentUser?.id)
          .map((f) => f.following_id),
      ),
    [state.follows, currentUser?.id],
  );

  const followedGames = useMemo(
    () =>
      state.games
        .filter((g) => followingIds.has(g.player_id))
        .sort((a, b) => new Date(b.played_at).getTime() - new Date(a.played_at).getTime())
        .slice(0, 5),
    [state.games, followingIds],
  );

  const hypedPosts = useMemo(
    () =>
      state.feedPosts
        .filter((p) => p.post_type === 'hype_match')
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
        .slice(0, 2),
    [state.feedPosts],
  );

  const upcomingEvents = useMemo(
    () =>
      [...state.events]
        .filter((ev) => new Date(ev.starts_at).getTime() >= Date.now() - 86400000)
        .sort((a, b) => new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime())
        .slice(0, 3),
    [state.events],
  );

  const sortedAnnouncements = useMemo(
    () =>
      [...state.announcements].sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      }),
    [state.announcements],
  );

  const getTeamName = (teamId: string) =>
    state.teams.find((t) => t.id === teamId)?.name ?? 'TBD';

  const firstName = currentUser?.display_name.split(' ')[0] || 'Bowler';

  return (
    <div className="space-y-5">
      {/* Greeting & Quick Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3.5">
          <Link to="/profile" aria-label="View your profile" className="shrink-0 hover:opacity-90 transition">
            <Avatar profile={currentUser} size="lg" />
          </Link>
          <div>
            <h1 className="font-display font-bold text-2xl sm:text-3xl text-[#1E2433]">
              Hey {firstName}! 🎳
            </h1>
            <p className="text-xs sm:text-sm text-[#5A6478] font-medium mt-0.5">
              Your leagues, upcoming matches, and alley buzz at a glance.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setInviteMode('practice');
              setInviteOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-2xl bg-white border-2 border-[#E6DFD2] hover:border-sky-400 text-[#1E2433] text-xs font-bold cursor-pointer shadow-[0_3px_0_#E5DEC9]"
          >
            <Sparkles className="h-3.5 w-3.5 text-sky-600" />
            Invite Practice
          </button>
          <button
            type="button"
            onClick={() => {
              setInviteMode('competitive');
              setInviteOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-2xl bg-white border-2 border-[#E6DFD2] hover:border-teal-400 text-[#1E2433] text-xs font-bold cursor-pointer shadow-[0_3px_0_#E5DEC9]"
          >
            <Swords className="h-3.5 w-3.5 text-teal-600" />
            Challenge Match
          </button>
          <Link
            to="/log"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl alley-btn-primary text-xs font-bold"
          >
            <Camera className="h-4 w-4" />
            Log Score
          </Link>
        </div>
      </div>

      {/* YOUR NEXT MOVE — Prioritized Guided Action Stack */}
      <section className="alley-card overflow-hidden">
        <div className="p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display font-bold text-base sm:text-lg text-[#1E2433] flex items-center gap-2">
                ⚡ Your Next Move
              </h2>
              <p className="text-xs text-[#5A6478] font-medium">
                {nextMoves.length > 0
                  ? `${nextMoves.length} quick action${nextMoves.length > 1 ? 's' : ''} to keep your leagues & matches rolling.`
                  : 'You’re completely caught up! Challenge a clubmate or join a new league.'}
              </p>
            </div>
            <Link
              to="/compete"
              className="text-xs font-bold text-teal-700 hover:underline flex items-center gap-1"
            >
              Compete Hub <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {nextMoves.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {nextMoves.slice(0, 4).map((action) => (
                <div
                  key={action.id}
                  className={`p-3.5 rounded-2xl border-2 flex flex-wrap items-center justify-between gap-3 ${
                    action.kind === 'confirm_match_score' ||
                    action.kind === 'confirm_challenge_score' ||
                    action.kind === 'handicap_expiring'
                      ? 'bg-amber-50 border-amber-200'
                      : action.kind === 'schedule_overdue' || action.kind === 'handicap_expired'
                        ? 'bg-rose-50 border-rose-200'
                        : 'bg-[#FAF6EE] border-[#E6DFD2]'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    {action.badgeText && (
                      <span
                        className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold uppercase mb-1 ${
                          action.kind === 'schedule_overdue' || action.kind === 'handicap_expired'
                            ? 'bg-rose-500 text-white'
                            : action.kind.startsWith('confirm') || action.kind === 'handicap_expiring'
                              ? 'bg-amber-500 text-white'
                              : 'bg-teal-100 text-teal-800'
                        }`}
                      >
                        {action.badgeText}
                      </span>
                    )}
                    <div className="text-xs font-display font-bold text-[#1E2433] truncate">
                      {action.title}
                    </div>
                    <div className="text-[11px] text-[#5A6478] font-medium truncate">
                      {action.subtitle}
                    </div>
                  </div>

                  <div className="shrink-0">
                    {action.kind === 'confirm_match_score' && action.entityId ? (
                      <button
                        type="button"
                        onClick={() => confirmMatchScores(action.entityId!)}
                        className="px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold cursor-pointer shadow-xs"
                      >
                        Confirm ✓
                      </button>
                    ) : action.kind === 'confirm_challenge_score' && action.entityId ? (
                      <button
                        type="button"
                        onClick={() => confirmChallengeScores(action.entityId!)}
                        className="px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold cursor-pointer shadow-xs"
                      >
                        Confirm ✓
                      </button>
                    ) : action.kind === 'add_to_calendar' && action.calendarEvent && action.entityId ? (
                      <AddToCalendarButton
                        compact
                        entityType={action.entityType === 'challenge' ? 'challenge' : 'match'}
                        entityId={action.entityId}
                        title={action.calendarEvent.title}
                        location={action.calendarEvent.location}
                        description={action.calendarEvent.description}
                        startsAtIso={action.calendarEvent.startsAtIso}
                      />
                    ) : action.kind === 'handicap_expiring' || action.kind === 'handicap_expired' ? (
                      <button
                        type="button"
                        onClick={() => {
                          setInviteMode('competitive');
                          setInviteOpen(true);
                        }}
                        className="px-3 py-1.5 rounded-xl alley-btn-primary text-xs font-bold cursor-pointer"
                      >
                        {action.ctaLabel}
                      </button>
                    ) : (
                      <Link
                        to={action.linkTo}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl alley-btn-primary text-xs font-bold"
                      >
                        {action.ctaLabel}
                      </Link>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-3.5 rounded-2xl bg-emerald-50/70 border-2 border-emerald-200 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs font-bold text-emerald-800">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                Zero pending confirmations or unscheduled rounds — nice!
              </div>
              <Link to="/compete" className="text-xs font-bold text-teal-700 hover:underline">
                Browse Leagues →
              </Link>
            </div>
          )}
        </div>
      </section>

      {/* MY ACTIVE LEAGUES & TOURNAMENTS */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="font-display font-bold text-lg text-[#1E2433] flex items-center gap-2">
            <Trophy className="h-5 w-5 text-teal-600" />
            My Active Leagues & Tournaments
          </h2>
          <Link to="/compete" className="text-xs font-bold text-teal-700 hover:underline">
            View all & join →
          </Link>
        </div>

        {myCompetitions.length === 0 ? (
          <div className="alley-card p-6 text-center space-y-2">
            <p className="text-sm font-bold text-[#1E2433]">
              You’re not entered in an active league or tournament yet!
            </p>
            <p className="text-xs text-[#5A6478]">
              Join a Singles/Doubles league or knockout tournament in the Compete Hub, or bowl casual & competitive games anytime.
            </p>
            <Link
              to="/compete"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl alley-btn-primary text-xs font-bold mt-2"
            >
              Browse Competitions
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {myCompetitions.map(({ season, status }) => {
              const rank = status.standing?.rank ?? 0;
              const match = status.currentRoundMatch;
              const oppId =
                match && status.team
                  ? match.home_team_id === status.team.id
                    ? match.away_team_id
                    : match.home_team_id
                  : null;
              const isTournament = season.competition_type === 'tournament';

              return (
                <Link
                  key={season.id}
                  to={`/compete?seasonId=${season.id}`}
                  className="alley-card p-4 hover:border-teal-400 transition flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          isTournament
                            ? 'bg-rose-100 text-rose-700'
                            : 'bg-teal-100 text-teal-800'
                        }`}
                      >
                        {isTournament ? 'Tournament' : 'League'} • {season.format}
                      </span>
                      <span className="text-xs font-display font-bold text-[#1E2433]">
                        {rank > 0 ? `${getPodiumMedal(rank)} #${rank}/${status.totalTeams}` : season.status}
                      </span>
                    </div>
                    <div className="font-display font-bold text-base text-[#1E2433] truncate">
                      {season.name}
                    </div>
                    <div className="text-[11px] text-[#5A6478] font-medium">
                      Round {season.current_round} of {season.total_rounds} •{' '}
                      {status.standing?.points ?? 0} pts
                      {status.isBehind && (
                        <span className="ml-1.5 text-rose-600 font-bold">
                          • {status.overdueMatches.length} overdue
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="pt-2 border-t border-[#EFE7DA] flex items-center justify-between text-xs">
                    {match && oppId ? (
                      <span className="font-semibold text-[#1E2433] truncate">
                        vs {getTeamName(oppId)}
                      </span>
                    ) : (
                      <span className="text-[#5A6478] font-medium">Open / Shootout play</span>
                    )}
                    <span className="font-bold text-teal-700 shrink-0 ml-2">Open →</span>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      {/* OFFICIAL HANDICAP & PERFORMANCE CHART + TODAY'S GAMES */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-7 alley-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display font-bold text-lg text-[#1E2433] flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-teal-600" />
                Official Stats & Form
              </h2>
              <p className="text-xs text-[#5A6478] font-medium">
                Handicap uses League, Tournament & verified Competitive games only
              </p>
            </div>
            <div className="flex gap-1 bg-[#FAF6EE] p-1 rounded-xl border border-[#E6DFD2] text-xs font-bold">
              {(['official', 'practice', 'all'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setTrendFilter(tab)}
                  className={`px-2.5 py-1 rounded-lg capitalize transition cursor-pointer ${
                    trendFilter === tab
                      ? 'bg-teal-500 text-white shadow-xs'
                      : 'text-[#5A6478] hover:text-[#1E2433]'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>

          {stats && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="p-3 rounded-2xl bg-teal-50/70 border border-teal-200">
                <div className="text-[11px] font-bold text-teal-800">Official Avg</div>
                <div className="font-display font-bold text-xl text-[#1E2433] tabular-nums mt-0.5">
                  {stats.officialAverage || '—'}
                </div>
                <div className="text-[10px] text-teal-700 font-semibold">
                  {stats.officialGamesCount} official games
                </div>
              </div>
              <div className="p-3 rounded-2xl bg-[#FAF6EE] border border-[#E6DFD2]">
                <div className="text-[11px] font-bold text-[#5A6478]">Handicap</div>
                <div className="font-display font-bold text-xl text-teal-700 tabular-nums mt-0.5">
                  {stats.handicapStatus === 'establishing' || stats.handicapStatus === 'expired'
                    ? '—'
                    : `+${stats.currentHandicap}`}
                </div>
                <div
                  className={`text-[10px] font-semibold ${
                    stats.handicapStatus === 'expiring_soon'
                      ? 'text-amber-700'
                      : stats.handicapStatus === 'expired'
                        ? 'text-rose-600'
                        : 'text-[#5A6478]'
                  }`}
                >
                  {stats.handicapStatus === 'establishing'
                    ? `Establishing (${stats.ratedMatchesInCycle}/3 matches)`
                    : stats.handicapStatus === 'expired'
                      ? 'Reset (>90d inactive)'
                      : stats.handicapStatus === 'expiring_soon'
                        ? `Best 3/5 (${stats.handicapAverage}) • Resets in ${stats.daysUntilHandicapReset}d`
                        : `Best 3/5 avg: ${stats.handicapAverage}`}
                </div>
              </div>
              <div className="p-3 rounded-2xl bg-[#FAF6EE] border border-[#E6DFD2]">
                <div className="text-[11px] font-bold text-[#5A6478]">Practice Avg</div>
                <div className="font-display font-bold text-xl text-sky-700 tabular-nums mt-0.5">
                  {stats.practiceAverage || '—'}
                </div>
                <div className="text-[10px] text-[#5A6478] font-medium">
                  {stats.practiceGamesCount} casual games
                </div>
              </div>
              <div className="p-3 rounded-2xl bg-[#FAF6EE] border border-[#E6DFD2]">
                <div className="text-[11px] font-bold text-[#5A6478]">Recent Form</div>
                <div
                  className={`font-display font-bold text-xl tabular-nums mt-0.5 flex items-center gap-1 ${
                    stats.recentTrendDelta >= 0 ? 'text-emerald-600' : 'text-rose-600'
                  }`}
                >
                  {stats.recentTrendDelta >= 0 ? (
                    <TrendingUp className="h-4 w-4" />
                  ) : (
                    <TrendingDown className="h-4 w-4" />
                  )}
                  {stats.recentTrendDelta >= 0 ? `+${stats.recentTrendDelta}` : stats.recentTrendDelta}
                </div>
                <div className="text-[10px] text-[#5A6478] font-medium">
                  High: {stats.highGame || '—'}
                </div>
              </div>
            </div>
          )}

          <div className="h-48 w-full pt-1">
            {chartData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-[#5A6478] bg-[#FAF6EE] rounded-2xl">
                No {trendFilter} games logged yet. Hit Log Score to start tracking!
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="scoreAreaGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#14B8A6" stopOpacity={0.32} />
                      <stop offset="100%" stopColor="#14B8A6" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#EDE5D8" />
                  <XAxis dataKey="date" tick={{ fill: '#5A6478', fontSize: 11 }} />
                  <YAxis domain={[100, 300]} tick={{ fill: '#5A6478', fontSize: 11 }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      border: '2px solid #E6DFD2',
                      borderRadius: '14px',
                      fontSize: '12px',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="score"
                    stroke="#0F766E"
                    strokeWidth={2.5}
                    fill="url(#scoreAreaGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>

        {/* TODAY'S GAMES & HYPED SHOWDOWNS */}
        <section className="lg:col-span-5 space-y-5">
          <div className="alley-card p-5 space-y-3">
            <h2 className="font-display font-bold text-lg text-[#1E2433] flex items-center gap-2">
              <Calendar className="h-5 w-5 text-teal-600" />
              Today’s Lanes
            </h2>

            {todaysBookings.length === 0 ? (
              <div className="p-4 rounded-2xl bg-[#FAF6EE] border border-[#E6DFD2] text-xs text-[#5A6478] font-medium">
                No sessions booked for today yet. Invite a friend to practice or a competitive match!
              </div>
            ) : (
              <div className="space-y-2.5">
                {todaysBookings.map((b) => (
                  <div
                    key={b.id}
                    className="p-3.5 rounded-2xl bg-[#FAF6EE] border-2 border-[#E6DFD2] space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-bold text-xs text-[#1E2433]">{b.title}</div>
                        <div className="text-[11px] text-[#5A6478] flex items-center gap-1 mt-0.5">
                          <MapPin className="h-3 w-3 text-teal-600" />
                          {b.alley_name}
                          {b.lane_number ? ` • ${b.lane_number}` : ''} •{' '}
                          {new Date(b.scheduled_at).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </div>
                      </div>
                      {b.status === 'confirmed' && (
                        <button
                          type="button"
                          onClick={() => updateBookingStatus(b.id, 'in_progress')}
                          className="px-2.5 py-1 rounded-xl bg-teal-500 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Play className="h-3 w-3" /> Start
                        </button>
                      )}
                    </div>
                    <AddToCalendarButton
                      compact
                      entityType="booking"
                      entityId={b.id}
                      title={b.title}
                      location={`${b.alley_name}${b.lane_number ? ` (${b.lane_number})` : ''}`}
                      startsAtIso={b.scheduled_at}
                    />
                  </div>
                ))}
              </div>
            )}
          </div>

          {hypedPosts.length > 0 && (
            <div className="alley-card p-5 space-y-3">
              <h2 className="font-display font-bold text-base text-[#1E2433] flex items-center gap-2">
                <Flame className="h-5 w-5 text-rose-500" />
                Featured & Hyped Matches
              </h2>
              {hypedPosts.map((post) => {
                const watchers = state.feedPlanRsvps.filter((r) => r.post_id === post.id);
                const watching = Boolean(
                  currentUser && watchers.some((r) => r.player_id === currentUser.id),
                );
                return (
                  <div
                    key={post.id}
                    className="p-3.5 rounded-2xl bg-rose-50/70 border-2 border-rose-200 space-y-2"
                  >
                    <div className="text-[11px] font-bold uppercase text-rose-700">
                      {post.hype_label || 'Featured Matchup'}
                    </div>
                    <p className="text-xs text-[#1E2433] font-medium">{post.content}</p>
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => togglePlanRsvp(post.id)}
                        className={`px-3 py-1 rounded-xl text-[11px] font-bold border-2 cursor-pointer ${
                          watching
                            ? 'bg-rose-500 border-rose-600 text-white'
                            : 'bg-white border-rose-200 text-rose-700 hover:bg-rose-100'
                        }`}
                      >
                        {watching ? '👀 Watching!' : "👀 I'll Be Watching"} ({watchers.length})
                      </button>
                      <Link to="/feed" className="text-[11px] font-bold text-teal-700 hover:underline">
                        Open Feed →
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* ANNOUNCEMENTS, EVENTS & CLUB ACTIVITY */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-6 alley-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-bold text-lg text-[#1E2433] flex items-center gap-2">
              <Megaphone className="h-5 w-5 text-rose-500" />
              Clubhouse Board
            </h2>
            <span className="text-xs text-[#5A6478] font-semibold">
              {sortedAnnouncements.length} notices
            </span>
          </div>

          <div className="space-y-2.5">
            {sortedAnnouncements.slice(0, 3).map((a) => (
              <div
                key={a.id}
                className={`p-3.5 rounded-2xl border-2 ${
                  a.priority === 'important'
                    ? 'bg-rose-50/70 border-rose-200'
                    : 'bg-[#FAF6EE] border-[#E6DFD2]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-xs text-[#1E2433]">{a.title}</span>
                  {a.pinned && (
                    <span className="px-2 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-bold">
                      PINNED
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#5A6478] mt-1">{a.body}</p>
              </div>
            ))}
          </div>

          {upcomingEvents.length > 0 && (
            <div className="pt-2 space-y-2">
              <div className="text-xs font-bold text-[#5A6478] uppercase tracking-wider">
                Upcoming Club Nights
              </div>
              {upcomingEvents.slice(0, 2).map((ev) => {
                const myRsvp = state.eventRsvps.find(
                  (r) => r.event_id === ev.id && r.player_id === currentUser?.id,
                )?.status;
                const goingCount = state.eventRsvps.filter(
                  (r) => r.event_id === ev.id && r.status === 'going',
                ).length;

                return (
                  <div
                    key={ev.id}
                    className="p-3 rounded-2xl bg-[#FAF6EE] border-2 border-[#E6DFD2] space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-bold text-xs text-[#1E2433]">{ev.title}</div>
                        <div className="text-[11px] text-[#5A6478] mt-0.5">
                          {new Date(ev.starts_at).toLocaleString([], {
                            weekday: 'short',
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}{' '}
                          • {ev.location}
                        </div>
                      </div>
                      <span className="text-[11px] font-bold text-teal-700 bg-teal-50 px-2 py-0.5 rounded-full border border-teal-200">
                        {goingCount} going
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex gap-1.5">
                        {(['going', 'maybe', 'not_going'] as EventRsvpStatus[]).map((st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() => rsvpEvent(ev.id, st)}
                            className={`px-2.5 py-1 rounded-xl text-[11px] font-bold border capitalize cursor-pointer ${
                              myRsvp === st
                                ? 'bg-teal-500 border-teal-600 text-white'
                                : 'bg-white border-[#E6DFD2] text-[#5A6478]'
                            }`}
                          >
                            {st === 'not_going' ? "Can't" : st}
                          </button>
                        ))}
                      </div>
                      <AddToCalendarButton
                        compact
                        entityType="event"
                        entityId={ev.id}
                        title={ev.title}
                        location={ev.location}
                        description={ev.description}
                        startsAtIso={ev.starts_at}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="lg:col-span-6 alley-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-bold text-lg text-[#1E2433] flex items-center gap-2">
              <Users className="h-5 w-5 text-teal-600" />
              Followed Bowlers
            </h2>
            <Link to="/feed" className="text-xs font-bold text-teal-700 hover:underline">
              Open Alley Feed →
            </Link>
          </div>

          {followedGames.length === 0 ? (
            <div className="p-6 text-center text-xs text-[#5A6478] bg-[#FAF6EE] rounded-2xl">
              Follow clubmates in the Alley Feed or Locker to see their latest games here!
            </div>
          ) : (
            <div className="space-y-2.5">
              {followedGames.map((g) => {
                const bowler = getProfile(g.player_id);
                return (
                  <div
                    key={g.id}
                    className="p-3 rounded-2xl bg-[#FAF6EE] border-2 border-[#E6DFD2] flex items-center justify-between gap-3"
                  >
                    <BowlerLink
                      profile={bowler}
                      playerId={g.player_id}
                      subtitle={`${g.game_type === 'tournament' ? 'Official' : g.game_type} • ${g.alley_name || 'Metro Lanes'}`}
                    />
                    <div className="text-right shrink-0">
                      <div className="font-display font-bold text-lg text-[#1E2433] tabular-nums">
                        {g.scratch_score}
                      </div>
                      <div className="text-[10px] font-bold text-teal-700">
                        {g.strikes}X / {g.spares}/
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      <InviteMatchModal
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        defaultMode={inviteMode}
      />
    </div>
  );
};
