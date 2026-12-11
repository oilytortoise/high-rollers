import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Award,
  Check,
  Copy,
  Flame,
  Plus,
  Sparkles,
  Trophy,
  UserPlus,
  Users,
} from 'lucide-react';
import { useAppData } from '@/context/AppDataContext';
import {
  DEFAULT_POINTS_CONFIG,
  computeCompetitionAwards,
  computePlayerSeasonStatus,
  computeStandings,
  formatCurrency,
} from '@/lib/bowling';
import { BookGameModal } from '@/components/BookGameModal';
import { BowlerLink } from '@/components/BowlerLink';
import { HeadToHeadBadge } from '@/components/HeadToHeadBadge';
import { InviteMatchModal } from '@/components/InviteMatchModal';
import { LeagueCalendarView } from '@/components/LeagueCalendarView';
import { MatchNegotiationPanel } from '@/components/MatchNegotiationPanel';
import { ScoreConfirmationCard } from '@/components/ScoreConfirmationCard';
import { TournamentBracketView } from '@/components/TournamentBracketView';
import type { Match } from '@/types/database';

type CompeteTab = 'standings' | 'matches' | 'calendar' | 'teams' | 'awards';

function getPodiumDisplay(rank: number): string {
  if (rank === 1) return '🥇';
  if (rank === 2) return '🥈';
  if (rank === 3) return '🥉';
  return String(rank);
}

export const LeaguePage: React.FC = () => {
  const {
    state,
    currentUser,
    getProfile,
    enterSeason,
    createTeam,
    joinTeam,
    toggleLookingForPartner,
  } = useAppData();

  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = (searchParams.get('tab') as CompeteTab) || 'standings';
  const paramSeasonId = searchParams.get('seasonId');

  const [activeTab, setActiveTab] = useState<CompeteTab>(
    ['standings', 'matches', 'calendar', 'teams', 'awards'].includes(initialTab)
      ? initialTab
      : 'standings',
  );
  const [selectedSeasonId, setSelectedSeasonId] = useState<string>(
    () =>
      paramSeasonId ??
      state.seasons.find((s) => s.status === 'active')?.id ??
      state.seasons[0]?.id ??
      '',
  );
  const [statusGroup, setStatusGroup] = useState<'all' | 'active' | 'registration' | 'completed'>('all');
  const [matchFilter, setMatchFilter] = useState<'all' | 'mine'>('all');
  const [bookModalOpen, setBookModalOpen] = useState(false);
  const [bookModalMatch, setBookModalMatch] = useState<Match | null>(null);
  const [practiceInviteOpen, setPracticeInviteOpen] = useState(false);
  const [practiceInviteNote, setPracticeInviteNote] = useState('');

  // Doubles team creation/joining state
  const [newTeamName, setNewTeamName] = useState('');
  const [lookingForPartner, setLookingForPartner] = useState(true);
  const [inviteCodeInput, setInviteCodeInput] = useState('');
  const [teamFeedback, setTeamFeedback] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  useEffect(() => {
    const tabParam = searchParams.get('tab') as CompeteTab | null;
    if (tabParam && ['standings', 'matches', 'calendar', 'teams', 'awards'].includes(tabParam)) {
      setActiveTab(tabParam);
    }
    const sid = searchParams.get('seasonId');
    if (sid && state.seasons.some((s) => s.id === sid)) {
      setSelectedSeasonId(sid);
    }
  }, [searchParams, state.seasons]);

  const season =
    state.seasons.find((s) => s.id === selectedSeasonId) ?? state.seasons[0] ?? null;

  const filteredSeasons = useMemo(
    () =>
      state.seasons.filter((s) => (statusGroup === 'all' ? true : s.status === statusGroup)),
    [state.seasons, statusGroup],
  );

  const standings = useMemo(
    () =>
      season
        ? computeStandings(
            season,
            state.teams,
            state.seasonEntries,
            state.matches,
            state.games,
          )
        : [],
    [season, state.teams, state.seasonEntries, state.matches, state.games],
  );

  const myEntry = useMemo(
    () =>
      season && currentUser
        ? state.seasonEntries.find(
            (e) => e.season_id === season.id && e.player_id === currentUser.id,
          ) ?? null
        : null,
    [season, currentUser, state.seasonEntries],
  );

  const myTeam = useMemo(
    () => (myEntry?.team_id ? state.teams.find((t) => t.id === myEntry.team_id) ?? null : null),
    [myEntry, state.teams],
  );

  const mySeasonStatus = useMemo(
    () =>
      season && currentUser
        ? computePlayerSeasonStatus(
            currentUser.id,
            season,
            state.teams,
            state.seasonEntries,
            state.matches,
            standings,
          )
        : null,
    [season, currentUser, state.teams, state.seasonEntries, state.matches, standings],
  );

  const seasonMatches = useMemo(() => {
    if (!season) return [];
    return state.matches
      .filter((m) => m.season_id === season.id)
      .filter((m) =>
        matchFilter === 'mine' && myTeam
          ? m.home_team_id === myTeam.id || m.away_team_id === myTeam.id
          : true,
      )
      .sort((a, b) => a.round_number - b.round_number);
  }, [season, state.matches, matchFilter, myTeam]);

  const openPartnerTeams = useMemo(() => {
    if (!season) return [];
    return state.teams.filter((t) => {
      if (t.season_id !== season.id) return false;
      const count = state.seasonEntries.filter(
        (e) => e.season_id === season.id && e.team_id === t.id,
      ).length;
      return count < 2 && (t.is_looking_for_partner || count === 1);
    });
  }, [season, state.teams, state.seasonEntries]);

  const awards = useMemo(
    () =>
      season
        ? computeCompetitionAwards(
            season,
            standings,
            state.matches,
            state.games,
            state.seasonEntries,
            state.profiles,
          )
        : [],
    [season, standings, state.matches, state.games, state.seasonEntries, state.profiles],
  );

  const changeTab = (tab: CompeteTab) => {
    setActiveTab(tab);
    setSearchParams(season ? { seasonId: season.id, tab } : { tab });
  };

  const selectSeason = (sid: string) => {
    setSelectedSeasonId(sid);
    setSearchParams({ seasonId: sid, tab: activeTab });
  };

  const getTeamName = (id: string) => {
    if (id === 'BYE') return 'BYE';
    if (id === 'TBD') return 'TBD';
    return state.teams.find((t) => t.id === id)?.name ?? 'TBD';
  };

  const getTeamCaptainId = (teamId: string) =>
    state.teams.find((t) => t.id === teamId)?.captain_id;

  const handleCreateTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!season || !newTeamName.trim()) return;
    await createTeam(season.id, newTeamName, lookingForPartner);
    setNewTeamName('');
    setTeamFeedback('Team created! Share your invite code with your partner.');
  };

  const handleJoinCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!season || !inviteCodeInput.trim()) return;
    const res = await joinTeam(season.id, inviteCodeInput);
    if (!res.ok) {
      setTeamFeedback(res.error || 'Could not join team.');
    } else {
      setInviteCodeInput('');
      setTeamFeedback('Boom — you’re teamed up! 🎉');
    }
  };

  if (!season) {
    return (
      <div className="alley-card p-8 text-center text-sm text-[#5A6478] font-medium">
        No leagues or tournaments created yet. Your Commissioner can start one in the Commish Desk!
      </div>
    );
  }

  const isTournament = season.competition_type === 'tournament';
  const pointsCfg = season.points_config ?? DEFAULT_POINTS_CONFIG;
  const enabledBonusRules = (season.bonus_rules ?? []).filter((r) => r.enabled);

  // Current round matchup focus
  const focusMatch =
    mySeasonStatus?.overdueMatches[0] ?? mySeasonStatus?.currentRoundMatch ?? null;
  const focusOpponentId =
    focusMatch && myTeam
      ? focusMatch.home_team_id === myTeam.id
        ? focusMatch.away_team_id
        : focusMatch.home_team_id
      : null;
  const focusOpponentCaptain = focusOpponentId ? getTeamCaptainId(focusOpponentId) : undefined;

  // Check if player has ANY loss in this season (for the fun "Book a Practice" button)
  const latestLossMatch = myTeam
    ? state.matches
        .filter(
          (m) =>
            m.season_id === season.id &&
            m.status === 'completed' &&
            (m.home_team_id === myTeam.id || m.away_team_id === myTeam.id) &&
            m.winner_team_id &&
            m.winner_team_id !== myTeam.id,
        )
        .sort((a, b) => b.round_number - a.round_number)[0] ?? null
    : null;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display font-bold text-2xl sm:text-3xl text-[#1E2433]">
            Compete Hub 🏆
          </h1>
          <p className="text-xs sm:text-sm text-[#5A6478] font-medium">
            Active & historical leagues, knockout tournaments, scheduling, and awards.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setBookModalMatch(null);
            setBookModalOpen(true);
          }}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl alley-btn-primary text-xs font-bold cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          Book a Lane
        </button>
      </div>

      {/* Filter & Competition Switcher */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {(['all', 'active', 'registration', 'completed'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusGroup(st)}
              className={`px-3 py-1 rounded-full text-[11px] font-bold capitalize border cursor-pointer transition ${
                statusGroup === st
                  ? 'bg-teal-500 border-teal-600 text-white'
                  : 'bg-white border-[#E6DFD2] text-[#5A6478] hover:text-[#1E2433]'
              }`}
            >
              {st === 'registration' ? 'Open to Join' : st === 'completed' ? 'Historical' : st}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-2">
          {filteredSeasons.map((s) => {
            const entered = state.seasonEntries.some(
              (e) => e.season_id === s.id && e.player_id === currentUser?.id,
            );
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => selectSeason(s.id)}
                className={`px-3.5 py-2 rounded-2xl text-xs font-bold border-2 transition cursor-pointer flex items-center gap-2 ${
                  s.id === season.id
                    ? 'bg-[#133C47] border-[#0B2B33] text-white shadow-[0_3px_0_#C8DFDC]'
                    : 'bg-white border-[#E6DFD2] text-[#5A6478] hover:border-teal-400 hover:text-[#1E2433]'
                }`}
              >
                <Trophy
                  className={`h-3.5 w-3.5 ${s.id === season.id ? 'text-teal-300' : 'text-teal-600'}`}
                />
                <span>{s.name}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[9px] uppercase font-bold ${
                    s.id === season.id
                      ? 'bg-white/15 text-teal-100'
                      : s.competition_type === 'tournament'
                        ? 'bg-rose-100 text-rose-700'
                        : 'bg-[#FAF6EE] text-[#5A6478]'
                  }`}
                >
                  {s.competition_type === 'tournament' ? 'Tourn' : 'League'}
                </span>
                {entered && (
                  <span className="h-2 w-2 rounded-full bg-emerald-400" title="You're in this competition" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Competition Banner */}
      <section className="alley-card overflow-hidden">
        <div className="pin-stripe-bar" />
        <div className="p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display font-bold text-xl text-[#1E2433]">{season.name}</h2>
              <span className="px-2.5 py-0.5 rounded-full bg-teal-100 text-teal-800 text-[11px] font-bold uppercase">
                {isTournament ? season.tournament_format?.replace('_', ' + ') || 'Tournament' : 'League'} •{' '}
                {season.format}
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-[#FAF6EE] border border-[#E6DFD2] text-[#5A6478] text-[11px] font-bold capitalize">
                {season.status}
              </span>
            </div>
            {season.description && (
              <p className="text-xs text-[#5A6478] font-medium max-w-2xl">{season.description}</p>
            )}
            <div className="flex flex-wrap gap-3 text-[11px] text-[#5A6478] font-semibold pt-1">
              <span>
                📅 {season.start_date} → {season.end_date}
              </span>
              <span>
                🎳 Round {season.current_round} of {season.total_rounds} • {season.games_per_match}{' '}
                games/match
              </span>
              <span>
                🎯 {season.scoring_mode === 'scratch' ? 'Scratch' : `Handicap (${season.handicap_percent}% of ${season.handicap_basis})`}
              </span>
              {season.entry_fee_cents > 0 && (
                <span>💵 Entry: {formatCurrency(season.entry_fee_cents, season.currency)}</span>
              )}
            </div>
          </div>

          {!myEntry && season.status !== 'completed' ? (
            <button
              type="button"
              onClick={() => enterSeason(season.id)}
              className="px-4 py-2.5 rounded-2xl alley-btn-primary text-xs font-bold cursor-pointer flex items-center gap-1.5"
            >
              <UserPlus className="h-4 w-4" />
              Join {isTournament ? 'Tournament' : 'League'}
            </button>
          ) : myEntry ? (
            <div className="text-right">
              <div className="text-[11px] font-bold text-[#5A6478]">Your Team</div>
              <div className="font-display font-bold text-base text-[#1E2433]">
                {myTeam?.name ?? 'Needs Doubles Partner'}
              </div>
              {mySeasonStatus?.standing && (
                <div className="text-xs font-bold text-teal-700">
                  {getPodiumDisplay(mySeasonStatus.standing.rank)} Rank #{mySeasonStatus.standing.rank} •{' '}
                  {mySeasonStatus.standing.points} pts
                </div>
              )}
            </div>
          ) : null}
        </div>
      </section>

      {/* MY ROUND STATUS HERO CARD (Guides player directly on what to do next) */}
      {myEntry && myTeam && (focusMatch || latestLossMatch) && (
        <section className="alley-card p-5 space-y-4">
          {focusMatch && focusOpponentId && focusOpponentId !== 'TBD' && focusOpponentId !== 'BYE' ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-full bg-[#133C47] text-white text-[10px] font-bold uppercase">
                      {focusMatch.round_number < season.current_round
                        ? `Overdue • Round ${focusMatch.round_number}`
                        : focusMatch.bracket_round || `Current Round ${focusMatch.round_number}`}
                    </span>
                    <span className="text-xs font-bold text-[#5A6478] capitalize">
                      Status: {focusMatch.status}
                    </span>
                  </div>
                  <h3 className="font-display font-bold text-lg text-[#1E2433] mt-1">
                    {myTeam.name} vs {getTeamName(focusOpponentId)}
                  </h3>
                  {focusOpponentCaptain && (
                    <div className="mt-1">
                      <HeadToHeadBadge opponentId={focusOpponentCaptain} />
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {focusMatch.status !== 'completed' && (
                    <Link
                      to={`/log?matchId=${focusMatch.id}`}
                      className="px-3.5 py-2 rounded-2xl alley-btn-primary text-xs font-bold"
                    >
                      Log Match Scores
                    </Link>
                  )}
                </div>
              </div>

              <ScoreConfirmationCard match={focusMatch} myTeamId={myTeam.id} />

              {focusMatch.status === 'completed' ? (
                <div className="p-4 rounded-2xl bg-[#FAF6EE] border-2 border-[#E6DFD2] flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-display font-bold text-[#1E2433] tabular-nums">
                      Final: {getTeamName(focusMatch.home_team_id)} {focusMatch.home_total_pins} –{' '}
                      {focusMatch.away_total_pins} {getTeamName(focusMatch.away_team_id)}
                    </div>
                    <div className="text-xs text-[#5A6478] font-medium">
                      Points: {focusMatch.home_points} – {focusMatch.away_points}
                      {(focusMatch.home_bonus_points ?? 0) + (focusMatch.away_bonus_points ?? 0) > 0 &&
                        ` (includes bonus pts)`}
                    </div>
                  </div>
                  {focusMatch.winner_team_id && focusMatch.winner_team_id !== myTeam.id && (
                    <button
                      type="button"
                      onClick={() => {
                        setPracticeInviteNote(
                          `Rematch warmup after Round ${focusMatch.round_number} loss 😅`,
                        );
                        setPracticeInviteOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-sky-50 border-2 border-sky-300 hover:bg-sky-100 text-sky-800 text-xs font-bold cursor-pointer"
                    >
                      <Sparkles className="h-4 w-4" />
                      Oof — Book a Practice 😅🎳
                    </button>
                  )}
                </div>
              ) : (
                <MatchNegotiationPanel match={focusMatch} season={season} myTeamId={myTeam.id} />
              )}
            </>
          ) : null}

          {latestLossMatch && (!focusMatch || focusMatch.status !== 'completed') && (
            <div className="p-3 rounded-2xl bg-sky-50/70 border border-sky-200 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs font-semibold text-sky-900">
                Took a tough L in Round {latestLossMatch.round_number} against{' '}
                <strong>
                  {getTeamName(
                    latestLossMatch.home_team_id === myTeam.id
                      ? latestLossMatch.away_team_id
                      : latestLossMatch.home_team_id,
                  )}
                </strong>
                ? Shake it off on the practice lanes!
              </div>
              <button
                type="button"
                onClick={() => {
                  setPracticeInviteNote(
                    `Shaking off Round ${latestLossMatch.round_number} — spare drills!`,
                  );
                  setPracticeInviteOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border-2 border-sky-300 hover:bg-sky-100 text-sky-800 text-xs font-bold cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Book a Practice 😅🎳
              </button>
            </div>
          )}
        </section>
      )}

      {/* Sub-Tabs */}
      <div className="flex flex-wrap gap-1.5 bg-white p-1.5 rounded-2xl border-2 border-[#E6DFD2] shadow-[0_3px_0_#E5DEC9]">
        {(
          [
            { id: 'standings', label: isTournament ? 'Bracket / Leaderboard' : 'Standings & Rules' },
            { id: 'matches', label: 'Draw & Matchups' },
            { id: 'calendar', label: 'Schedule Calendar' },
            { id: 'teams', label: 'Teams & Entry' },
            { id: 'awards', label: 'Awards 🏆' },
          ] as { id: CompeteTab; label: string }[]
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => changeTab(tab.id)}
            className={`flex-1 min-w-[115px] py-2 px-3 rounded-xl text-xs font-bold cursor-pointer transition ${
              activeTab === tab.id
                ? 'bg-teal-500 text-white shadow-xs'
                : 'text-[#5A6478] hover:text-[#1E2433]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB 1: STANDINGS / TOURNAMENT BRACKET */}
      {activeTab === 'standings' &&
        (isTournament ? (
          <TournamentBracketView
            season={season}
            matches={state.matches.filter((m) => m.season_id === season.id)}
            myTeamId={myTeam?.id}
          />
        ) : (
          <div className="space-y-4">
            <div className="alley-card overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b-2 border-[#E6DFD2] bg-[#FAF6EE] text-[#5A6478] uppercase text-[10px]">
                      <th className="py-3 px-4">#</th>
                      <th className="py-3 px-4">Player / Team</th>
                      <th className="py-3 px-4 text-center">P</th>
                      <th className="py-3 px-4 text-center">W-L-T</th>
                      <th className="py-3 px-4 text-right">Pins</th>
                      <th className="py-3 px-4 text-right">Avg</th>
                      <th className="py-3 px-4 text-right">Bonus</th>
                      <th className="py-3 px-4 text-right">Pts</th>
                    </tr>
                  </thead>
                  <tbody>
                    {standings.map((row) => {
                      const isMine = row.team.id === myTeam?.id;
                      return (
                        <tr
                          key={row.team.id}
                          className={`border-b border-[#F0EAE0] ${
                            isMine ? 'bg-teal-50/80' : 'hover:bg-[#FAF6EE]/60'
                          }`}
                        >
                          <td className="py-3 px-4 font-display font-bold text-sm">
                            {getPodiumDisplay(row.rank)}
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-bold text-[#1E2433]">{row.team.name}</div>
                            <div className="flex flex-wrap gap-2 mt-0.5">
                              {row.memberIds.map((pid) => (
                                <BowlerLink
                                  key={pid}
                                  profile={getProfile(pid)}
                                  playerId={pid}
                                  showAvatar={false}
                                  className="text-[11px]"
                                />
                              ))}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-center tabular-nums font-semibold">
                            {row.played}
                          </td>
                          <td className="py-3 px-4 text-center tabular-nums font-semibold">
                            {row.wins}-{row.losses}-{row.ties}
                          </td>
                          <td className="py-3 px-4 text-right tabular-nums">{row.totalPins}</td>
                          <td className="py-3 px-4 text-right tabular-nums">{row.average || '—'}</td>
                          <td className="py-3 px-4 text-right tabular-nums text-teal-700 font-semibold">
                            {row.bonusPoints > 0 ? `+${row.bonusPoints}` : '—'}
                          </td>
                          <td className="py-3 px-4 text-right tabular-nums font-display font-bold text-sm text-[#1E2433]">
                            {row.points}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Scoring & Bonus Rules Card */}
            <div className="alley-card p-5 space-y-3">
              <h3 className="font-display font-bold text-base text-[#1E2433]">
                League Points & Bonus Rules
              </h3>
              <div className="text-xs text-[#5A6478] font-medium">
                {season.points_mode === 'per_game_series' ? (
                  <span>
                    <strong>Per-Game + Series:</strong> {pointsCfg.per_game_win} pt per game won (
                    {pointsCfg.per_game_tie} tie) + {pointsCfg.series_bonus} pts for total series win.
                  </span>
                ) : (
                  <span>
                    <strong>Match Total:</strong> {pointsCfg.win} pts win, {pointsCfg.tie} pt tie,{' '}
                    {pointsCfg.loss} pts loss.
                  </span>
                )}
              </div>
              {enabledBonusRules.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {enabledBonusRules.map((rule) => (
                    <span
                      key={rule.id}
                      className="px-3 py-1 rounded-full bg-teal-50 border border-teal-200 text-[11px] font-bold text-teal-800"
                    >
                      {rule.label}: +{rule.points} pt{rule.points === 1 ? '' : 's'}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        ))}

      {/* TAB 2: DRAW & MATCHUPS */}
      {activeTab === 'matches' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-bold text-[#5A6478]">
              Showing {seasonMatches.length} matches
            </div>
            {myTeam && (
              <div className="flex gap-1 bg-white p-1 rounded-xl border border-[#E6DFD2] text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setMatchFilter('all')}
                  className={`px-3 py-1 rounded-lg cursor-pointer ${
                    matchFilter === 'all' ? 'bg-teal-500 text-white' : 'text-[#5A6478]'
                  }`}
                >
                  All Draw
                </button>
                <button
                  type="button"
                  onClick={() => setMatchFilter('mine')}
                  className={`px-3 py-1 rounded-lg cursor-pointer ${
                    matchFilter === 'mine' ? 'bg-teal-500 text-white' : 'text-[#5A6478]'
                  }`}
                >
                  My Matchups
                </button>
              </div>
            )}
          </div>

          {seasonMatches.length === 0 ? (
            <div className="alley-card p-8 text-center text-xs text-[#5A6478]">
              No matches generated yet for this competition.
            </div>
          ) : (
            <div className="space-y-3">
              {seasonMatches.map((m) => {
                const isMine =
                  Boolean(myTeam) && (m.home_team_id === myTeam?.id || m.away_team_id === myTeam?.id);
                const myLost =
                  isMine &&
                  m.status === 'completed' &&
                  m.winner_team_id &&
                  m.winner_team_id !== myTeam?.id;

                return (
                  <div
                    key={m.id}
                    className={`alley-card p-4 space-y-3 ${
                      m.is_hyped ? 'border-rose-300 bg-rose-50/20' : isMine ? 'border-teal-300' : ''
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2.5 py-0.5 rounded-full bg-[#FAF6EE] border border-[#E6DFD2] text-[10px] font-bold uppercase text-[#5A6478]">
                          {m.bracket_round || `Round ${m.round_number}`}
                        </span>
                        {m.is_hyped && (
                          <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[10px] font-bold flex items-center gap-1">
                            <Flame className="h-3 w-3" /> {m.hype_label || 'Featured'}
                          </span>
                        )}
                        {m.round_number < season.current_round && m.status !== 'completed' && (
                          <span className="px-2 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-bold">
                            Overdue
                          </span>
                        )}
                      </div>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold capitalize ${
                          m.status === 'completed'
                            ? 'bg-emerald-100 text-emerald-800'
                            : m.status === 'booked'
                              ? 'bg-teal-100 text-teal-800'
                              : 'bg-[#FAF6EE] text-[#5A6478]'
                        }`}
                      >
                        {m.status}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 items-center gap-2">
                      <div
                        className={`font-display font-bold text-base ${
                          m.winner_team_id === m.home_team_id ? 'text-emerald-700' : 'text-[#1E2433]'
                        }`}
                      >
                        {getTeamName(m.home_team_id)}
                      </div>
                      <div className="text-center font-display font-bold text-sm text-[#5A6478] tabular-nums">
                        {m.status === 'completed' || m.home_total_pins > 0 || m.away_total_pins > 0
                          ? `${m.home_total_pins} – ${m.away_total_pins} pins`
                          : 'vs'}
                      </div>
                      <div
                        className={`font-display font-bold text-base sm:text-right ${
                          m.winner_team_id === m.away_team_id ? 'text-emerald-700' : 'text-[#1E2433]'
                        }`}
                      >
                        {getTeamName(m.away_team_id)}
                      </div>
                    </div>

                    {m.bonus_awards && m.bonus_awards.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {m.bonus_awards.map((b, i) => (
                          <span
                            key={`${b.rule_id}-${i}`}
                            className="px-2 py-0.5 rounded-full bg-teal-50 border border-teal-200 text-[10px] font-bold text-teal-800"
                          >
                            {getTeamName(b.team_id)}: {b.label} (+{b.points})
                          </span>
                        ))}
                      </div>
                    )}

                    <ScoreConfirmationCard match={m} myTeamId={myTeam?.id} />

                    {m.status !== 'completed' &&
                      isMine &&
                      m.home_team_id !== 'TBD' &&
                      m.away_team_id !== 'TBD' && (
                        <MatchNegotiationPanel match={m} season={season} myTeamId={myTeam?.id} />
                      )}

                    {m.status === 'booked' && m.scheduled_at && !isMine && (
                      <div className="text-xs text-[#5A6478] font-medium flex flex-wrap items-center justify-between gap-2 pt-1">
                        <span>
                          📅{' '}
                          {new Date(m.scheduled_at).toLocaleString([], {
                            weekday: 'short',
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}{' '}
                          • {m.alley_name || 'Metro Lanes'}
                        </span>
                      </div>
                    )}

                    {myLost && (
                      <div className="pt-1 flex justify-end">
                        <button
                          type="button"
                          onClick={() => {
                            setPracticeInviteNote(
                              `Bounce-back practice after Round ${m.round_number} 😅`,
                            );
                            setPracticeInviteOpen(true);
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-50 border-2 border-sky-200 hover:bg-sky-100 text-sky-800 text-xs font-bold cursor-pointer"
                        >
                          <Sparkles className="h-3.5 w-3.5" />
                          Book a Practice 😅
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: LEAGUE CALENDAR */}
      {activeTab === 'calendar' && (
        <LeagueCalendarView
          season={season}
          matches={state.matches.filter((m) => m.season_id === season.id)}
          myTeamId={myTeam?.id}
        />
      )}

      {/* TAB 4: TEAMS & ENTRY */}
      {activeTab === 'teams' && (
        <div className="space-y-4">
          {teamFeedback && (
            <div className="p-3.5 rounded-2xl bg-teal-50 border-2 border-teal-200 text-xs font-bold text-teal-900">
              {teamFeedback}
            </div>
          )}

          {season.format === 'doubles' && myEntry && !myTeam && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <form onSubmit={handleCreateTeam} className="alley-card p-5 space-y-3">
                <h3 className="font-display font-bold text-base text-[#1E2433]">
                  Create a Doubles Team
                </h3>
                <input
                  type="text"
                  required
                  value={newTeamName}
                  onChange={(e) => setNewTeamName(e.target.value)}
                  placeholder="Team Name (e.g. Spare Me)"
                  className="w-full px-3.5 py-2 rounded-2xl bg-[#FAF6EE] border-2 border-[#E6DFD2] text-sm font-semibold"
                />
                <label className="flex items-center gap-2 text-xs font-semibold text-[#5A6478]">
                  <input
                    type="checkbox"
                    checked={lookingForPartner}
                    onChange={(e) => setLookingForPartner(e.target.checked)}
                  />
                  List on “Looking for Partner” board
                </label>
                <button
                  type="submit"
                  className="w-full py-2 rounded-2xl alley-btn-primary text-xs font-bold cursor-pointer"
                >
                  Create Team & Get Code
                </button>
              </form>

              <form onSubmit={handleJoinCode} className="alley-card p-5 space-y-3">
                <h3 className="font-display font-bold text-base text-[#1E2433]">
                  Join Partner via Invite Code
                </h3>
                <input
                  type="text"
                  required
                  value={inviteCodeInput}
                  onChange={(e) => setInviteCodeInput(e.target.value)}
                  placeholder="4-letter code (e.g. GLRY)"
                  className="w-full px-3.5 py-2 rounded-2xl bg-[#FAF6EE] border-2 border-[#E6DFD2] text-sm font-semibold uppercase"
                />
                <button
                  type="submit"
                  className="w-full py-2 rounded-2xl alley-btn-primary text-xs font-bold cursor-pointer"
                >
                  Join Team
                </button>
              </form>
            </div>
          )}

          {openPartnerTeams.length > 0 && (
            <div className="alley-card p-5 space-y-3">
              <h3 className="font-display font-bold text-base text-[#1E2433] flex items-center gap-2">
                <Users className="h-4 w-4 text-teal-600" />
                Teams Looking for a Partner
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {openPartnerTeams.map((t) => (
                  <div
                    key={t.id}
                    className="p-3.5 rounded-2xl bg-[#FAF6EE] border-2 border-[#E6DFD2] flex items-center justify-between gap-2"
                  >
                    <div>
                      <div className="font-bold text-sm text-[#1E2433]">{t.name}</div>
                      <div className="text-[11px] text-[#5A6478]">
                        Captain: {getProfile(t.captain_id)?.display_name} • Code:{' '}
                        <strong>{t.invite_code}</strong>
                      </div>
                    </div>
                    {myEntry && !myTeam && (
                      <button
                        type="button"
                        onClick={() => joinTeam(season.id, t.id)}
                        className="px-3 py-1.5 rounded-xl alley-btn-primary text-xs font-bold cursor-pointer"
                      >
                        Team Up
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="alley-card p-5 space-y-3">
            <h3 className="font-display font-bold text-base text-[#1E2433]">
              Registered Roster ({state.teams.filter((t) => t.season_id === season.id).length})
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {state.teams
                .filter((t) => t.season_id === season.id)
                .map((t) => {
                  const members = state.seasonEntries.filter(
                    (e) => e.season_id === season.id && e.team_id === t.id,
                  );
                  return (
                    <div
                      key={t.id}
                      className="p-3.5 rounded-2xl bg-[#FAF6EE] border-2 border-[#E6DFD2] space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-display font-bold text-sm text-[#1E2433]">
                          {t.name}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard?.writeText(t.invite_code);
                              setCopiedCode(t.invite_code);
                              setTimeout(() => setCopiedCode(null), 1500);
                            }}
                            className="px-2 py-0.5 rounded-lg bg-white border border-[#E6DFD2] text-[10px] font-bold text-[#5A6478] flex items-center gap-1 cursor-pointer"
                          >
                            {copiedCode === t.invite_code ? (
                              <Check className="h-3 w-3 text-emerald-600" />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                            {t.invite_code}
                          </button>
                          {t.captain_id === currentUser?.id && season.format === 'doubles' && (
                            <button
                              type="button"
                              onClick={() => toggleLookingForPartner(t.id)}
                              className="text-[10px] font-bold text-teal-700 hover:underline cursor-pointer"
                            >
                              {t.is_looking_for_partner ? 'Unlist' : 'Seek Partner'}
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {members.map((m) => (
                          <BowlerLink
                            key={m.id}
                            profile={getProfile(m.player_id)}
                            playerId={m.player_id}
                            avatarSize="sm"
                          />
                        ))}
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: END-OF-LEAGUE AWARDS & TROPHY ROOM */}
      {activeTab === 'awards' && (
        <div className="alley-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-display font-bold text-lg text-[#1E2433] flex items-center gap-2">
                <Award className="h-5 w-5 text-teal-600" />
                {season.status === 'completed'
                  ? 'Official Awards & Trophy Room'
                  : 'Projected Season Leaders & Honors'}
              </h3>
              <p className="text-xs text-[#5A6478] font-medium">
                {season.status === 'completed'
                  ? 'Final honors archived for this completed competition.'
                  : 'Live projections based on scores bowled so far — locked in when the competition finishes.'}
              </p>
            </div>
          </div>

          {awards.length === 0 ? (
            <div className="p-6 text-center text-xs text-[#5A6478] bg-[#FAF6EE] rounded-2xl">
              Bowl some games to start populating the Trophy Room!
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {awards.map((aw) => (
                <div
                  key={aw.id}
                  className="p-4 rounded-2xl bg-[#FAF6EE] border-2 border-[#E6DFD2] flex items-start gap-3"
                >
                  <div className="h-11 w-11 rounded-2xl bg-white border-2 border-[#E6DFD2] flex items-center justify-center text-2xl shrink-0">
                    {aw.emoji}
                  </div>
                  <div className="min-w-0">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-teal-700">
                      {aw.title}
                    </div>
                    <div className="font-display font-bold text-base text-[#1E2433] truncate">
                      {aw.subtitle}
                    </div>
                    <div className="text-xs font-semibold text-[#5A6478] mt-0.5">
                      {aw.metricLabel}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <BookGameModal
        open={bookModalOpen}
        onClose={() => setBookModalOpen(false)}
        defaultMatch={bookModalMatch}
      />

      <InviteMatchModal
        open={practiceInviteOpen}
        onClose={() => setPracticeInviteOpen(false)}
        defaultMode="practice"
        defaultTitleNote={practiceInviteNote}
      />
    </div>
  );
};
