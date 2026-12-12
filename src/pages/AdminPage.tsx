import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  CalendarPlus,
  Check,
  CheckCircle2,
  Copy,
  DollarSign,
  Edit3,
  Flame,
  Globe,
  Link2,
  Mail,
  Megaphone,
  Plus,
  PlusCircle,
  Save,
  Settings,
  Shield,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useAppData } from '@/context/AppDataContext';
import {
  DEFAULT_BONUS_RULES,
  DEFAULT_POINTS_CONFIG,
  analyzeMatchupChange,
  formatCurrency,
} from '@/lib/bowling';
import { Avatar } from '@/components/Avatar';
import type {
  BonusRule,
  CompetitionType,
  EventType,
  PaymentStatus,
  PointsConfig,
  PointsMode,
  ScoringMode,
  SeasonFormat,
  SeasonStatus,
  TournamentFormat,
} from '@/types/database';

type SeasonInnerTab = 'players' | 'schedule' | 'comms' | 'details';
type OverviewGlobalTab = 'members' | 'disputes' | 'global_comms';

const VALID_INNER_TABS: SeasonInnerTab[] = ['players', 'schedule', 'comms', 'details'];

const INPUT_CLASS =
  'w-full px-3.5 py-2 rounded-2xl bg-[#FAF6EE] border-2 border-[#E6DFD2] text-sm font-semibold text-[#1E2433] focus:outline-none focus:bg-white focus:border-teal-500';
const OPTION_CLASS = 'bg-white text-[#1E2433]';

export const AdminPage: React.FC = () => {
  const {
    state,
    currentUser,
    getProfile,
    createSeason,
    updateSeason,
    generateSeasonSchedule,
    generateStepladder,
    updateMatchPairing,
    hypeMatchToFeed,
    confirmMatchScores,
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
  } = useAppData();

  const [searchParams, setSearchParams] = useSearchParams();
  const seasonIdParam = searchParams.get('seasonId');
  const rawTabParam = searchParams.get('tab') as SeasonInnerTab | null;
  const innerTab: SeasonInnerTab =
    rawTabParam && VALID_INNER_TABS.includes(rawTabParam) ? rawTabParam : 'players';

  const [feedback, setFeedback] = useState<string | null>(null);
  const [showCreateSeason, setShowCreateSeason] = useState(false);
  const [overviewGlobalTab, setOverviewGlobalTab] = useState<OverviewGlobalTab>('members');

  // Create competition form state
  const [sName, setSName] = useState('');
  const [sCompType, setSCompType] = useState<CompetitionType>('league');
  const [sTournFormat, setSTournFormat] = useState<TournamentFormat>('knockout');
  const [sFormat, setSFormat] = useState<SeasonFormat>('doubles');
  const [sScoring, setSScoring] = useState<ScoringMode>('handicap');
  const [sBasis, setSBasis] = useState<number>(200);
  const [sPct, setSPct] = useState<number>(80);
  const [sPointsMode, setSPointsMode] = useState<PointsMode>('per_game_series');
  const [sPointsCfg, setSPointsCfg] = useState<PointsConfig>(DEFAULT_POINTS_CONFIG);
  const [sBonusRules, setSBonusRules] = useState<BonusRule[]>(() =>
    DEFAULT_BONUS_RULES.map((r) => ({ ...r })),
  );
  const [customRuleLabel, setCustomRuleLabel] = useState('');
  const [customRulePts, setCustomRulePts] = useState(1);
  const [sRounds, setSRounds] = useState<number>(8);
  const [sGames, setSGames] = useState<number>(3);
  const [sFeeDollars, setSFeeDollars] = useState<number>(35);
  const [sStartDate, setSStartDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [sEndDate, setSEndDate] = useState<string>(() => {
    const d = new Date(Date.now() + 60 * 86400000);
    return d.toISOString().slice(0, 10);
  });
  const [sPrizes, setSPrizes] = useState('');
  const [sDescription, setSDescription] = useState('');

  // Season drill-down states
  const [feeFilter, setFeeFilter] = useState<'all' | PaymentStatus>('all');
  const [addPlayerId, setAddPlayerId] = useState<string>('');
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [scheduleFilter, setScheduleFilter] = useState<
    'all' | 'upcoming' | 'overdue' | 'completed'
  >('all');

  // Manual matchup editor state
  const [editingMatchId, setEditingMatchId] = useState<string | null>(null);
  const [editHomeTeamId, setEditHomeTeamId] = useState<string>('');
  const [editAwayTeamId, setEditAwayTeamId] = useState<string>('');

  // Score override state
  const [overrideMatchId, setOverrideMatchId] = useState<string | null>(null);
  const [ovHomePins, setOvHomePins] = useState(0);
  const [ovAwayPins, setOvAwayPins] = useState(0);
  const [ovHomePts, setOvHomePts] = useState(2);
  const [ovAwayPts, setOvAwayPts] = useState(0);

  // Members & Invites state
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [confirmDeleteUserId, setConfirmDeleteUserId] = useState<string | null>(null);

  // Announcement & Event forms
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [annPinned, setAnnPinned] = useState(true);
  const [annPriority, setAnnPriority] = useState<'normal' | 'important'>('normal');

  const [evTitle, setEvTitle] = useState('');
  const [evType, setEvType] = useState<EventType>('league_night');
  const [evLocation, setEvLocation] = useState('Metro Lanes');
  const [evStarts, setEvStarts] = useState(() => {
    const d = new Date(Date.now() + 5 * 86400000);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T19:00`;
  });
  const [evDesc, setEvDesc] = useState('');

  // Season Details & Rules edit form
  const [editName, setEditName] = useState('');
  const [editFormat, setEditFormat] = useState<SeasonFormat>('doubles');
  const [editScoring, setEditScoring] = useState<ScoringMode>('handicap');
  const [editBasis, setEditBasis] = useState<number>(200);
  const [editPct, setEditPct] = useState<number>(80);
  const [editPointsMode, setEditPointsMode] = useState<PointsMode>('match_total');
  const [editBonusRules, setEditBonusRules] = useState<BonusRule[]>([]);
  const [editFeeDollars, setEditFeeDollars] = useState<number>(0);
  const [editRounds, setEditRounds] = useState<number>(8);
  const [editGames, setEditGames] = useState<number>(3);
  const [editStartDate, setEditStartDate] = useState('');
  const [editEndDate, setEditEndDate] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editPrizes, setEditPrizes] = useState('');

  const selectedSeason = useMemo(
    () => (seasonIdParam ? state.seasons.find((s) => s.id === seasonIdParam) ?? null : null),
    [seasonIdParam, state.seasons],
  );

  useEffect(() => {
    if (!selectedSeason) return;
    setEditName(selectedSeason.name);
    setEditFormat(selectedSeason.format);
    setEditScoring(selectedSeason.scoring_mode);
    setEditBasis(selectedSeason.handicap_basis);
    setEditPct(selectedSeason.handicap_percent);
    setEditPointsMode(selectedSeason.points_mode ?? 'match_total');
    setEditBonusRules(
      (selectedSeason.bonus_rules && selectedSeason.bonus_rules.length > 0
        ? selectedSeason.bonus_rules
        : DEFAULT_BONUS_RULES
      ).map((r) => ({ ...r })),
    );
    setEditFeeDollars(selectedSeason.entry_fee_cents / 100);
    setEditRounds(selectedSeason.total_rounds);
    setEditGames(selectedSeason.games_per_match);
    setEditStartDate(selectedSeason.start_date);
    setEditEndDate(selectedSeason.end_date);
    setEditDescription(selectedSeason.description ?? '');
    setEditPrizes(selectedSeason.prize_pool_notes ?? '');
    setAddPlayerId('');
    setFeeFilter('all');
    setScheduleFilter('all');
    setEditingMatchId(null);
  }, [selectedSeason?.id]);

  const seasonEntries = useMemo(
    () =>
      selectedSeason
        ? state.seasonEntries.filter((e) => e.season_id === selectedSeason.id)
        : [],
    [selectedSeason, state.seasonEntries],
  );

  const seasonTeams = useMemo(
    () =>
      selectedSeason ? state.teams.filter((t) => t.season_id === selectedSeason.id) : [],
    [selectedSeason, state.teams],
  );

  const seasonMatches = useMemo(
    () =>
      selectedSeason
        ? state.matches
            .filter((m) => m.season_id === selectedSeason.id)
            .sort((a, b) => a.round_number - b.round_number)
        : [],
    [selectedSeason, state.matches],
  );

  const seasonAnnouncements = useMemo(
    () =>
      selectedSeason
        ? state.announcements
            .filter((a) => a.season_id === selectedSeason.id)
            .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
        : [],
    [selectedSeason, state.announcements],
  );

  const seasonEvents = useMemo(
    () =>
      selectedSeason
        ? state.events
            .filter((e) => e.season_id === selectedSeason.id)
            .sort((a, b) => new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime())
        : [],
    [selectedSeason, state.events],
  );

  const globalAnnouncements = useMemo(
    () =>
      state.announcements
        .filter((a) => !a.season_id)
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()),
    [state.announcements],
  );

  const globalEvents = useMemo(
    () =>
      state.events
        .filter((e) => !e.season_id)
        .sort((a, b) => new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime()),
    [state.events],
  );

  const pendingScoreMatches = useMemo(
    () =>
      state.matches.filter(
        (m) => m.score_status === 'pending_confirmation' || m.score_status === 'disputed',
      ),
    [state.matches],
  );

  const matchupWarnings = useMemo(() => {
    if (!selectedSeason || !editingMatchId || !editHomeTeamId || !editAwayTeamId) return [];
    return analyzeMatchupChange(
      selectedSeason,
      state.matches,
      state.teams,
      editingMatchId,
      editHomeTeamId,
      editAwayTeamId,
    );
  }, [selectedSeason, editingMatchId, editHomeTeamId, editAwayTeamId, state.matches, state.teams]);

  if (currentUser?.role !== 'admin') {
    return (
      <div className="max-w-lg mx-auto alley-card !border-rose-200 p-8 text-center space-y-2">
        <Shield className="h-9 w-9 text-rose-500 mx-auto" />
        <h1 className="font-display font-bold text-xl text-[#1E2433]">
          Commissioner Access Only 🎳
        </h1>
        <p className="text-xs text-[#5A6478] font-medium">
          This desk is reserved for league commissioners. In Demo Mode, switch to Alex Mercer
          (Commish) in the top bar to preview it.
        </p>
      </div>
    );
  }

  const notifyFeedback = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 4000);
  };

  const openSeason = (seasonId: string, tab: SeasonInnerTab = 'players') => {
    setSearchParams({ seasonId, tab });
  };

  const setSeasonTab = (tab: SeasonInnerTab) => {
    if (!selectedSeason) return;
    setSearchParams({ seasonId: selectedSeason.id, tab });
  };

  const backToOverview = () => setSearchParams({});

  const handleCreateSeason = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sName.trim()) return;
    const created = await createSeason({
      name: sName,
      format: sFormat,
      competition_type: sCompType,
      tournament_format: sCompType === 'tournament' ? sTournFormat : null,
      start_date: sStartDate,
      end_date: sEndDate,
      total_rounds: sRounds,
      games_per_match: sGames,
      scoring_mode: sScoring,
      handicap_basis: sBasis,
      handicap_percent: sScoring === 'handicap' ? sPct : 0,
      points_mode: sPointsMode,
      points_config: sPointsCfg,
      bonus_rules: sBonusRules,
      entry_fee_cents: Math.max(0, Math.round(sFeeDollars * 100)),
      currency: 'NZD',
      prize_pool_notes: sPrizes.trim() || undefined,
      description: sDescription.trim() || undefined,
    });
    setSName('');
    setSPrizes('');
    setSDescription('');
    setShowCreateSeason(false);
    notifyFeedback(`Created "${created.name}"!`);
    openSeason(created.id, 'players');
  };

  const addCustomRuleToCreate = () => {
    if (!customRuleLabel.trim()) return;
    setSBonusRules((prev) => [
      ...prev,
      {
        id: `custom-${Date.now().toString(36)}`,
        label: customRuleLabel.trim(),
        trigger: 'custom',
        points: customRulePts,
        enabled: true,
      },
    ]);
    setCustomRuleLabel('');
  };

  const renderCommsSection = (scopeSeasonId: string | null, scopeLabel: string) => {
    const scopedAnnouncements = scopeSeasonId ? seasonAnnouncements : globalAnnouncements;
    const scopedEvents = scopeSeasonId ? seasonEvents : globalEvents;

    return (
      <div className="space-y-4">
        <div className="p-3.5 rounded-2xl bg-teal-50 border-2 border-teal-200 text-xs font-bold text-teal-900 flex items-center gap-2">
          {scopeSeasonId ? (
            <Users className="h-4 w-4 text-teal-700 shrink-0" />
          ) : (
            <Globe className="h-4 w-4 text-teal-700 shrink-0" />
          )}
          <span>{scopeLabel}</span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="space-y-4">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!annTitle.trim() || !annBody.trim()) return;
                await createAnnouncement({
                  season_id: scopeSeasonId,
                  title: annTitle,
                  body: annBody,
                  pinned: annPinned,
                  priority: annPriority,
                });
                setAnnTitle('');
                setAnnBody('');
                notifyFeedback('Broadcast announcement posted & notifications sent!');
              }}
              className="alley-card p-4 space-y-3"
            >
              <h3 className="font-display font-bold text-base text-[#1E2433] flex items-center gap-2">
                <Megaphone className="h-4 w-4 text-rose-500" />
                {scopeSeasonId ? 'Broadcast to League Players' : 'Club-Wide Broadcast'}
              </h3>
              <input
                type="text"
                required
                placeholder="Headline (e.g. Finals Night & Trophies!)"
                value={annTitle}
                onChange={(e) => setAnnTitle(e.target.value)}
                className={INPUT_CLASS}
              />
              <textarea
                rows={3}
                required
                placeholder="Announcement details…"
                value={annBody}
                onChange={(e) => setAnnBody(e.target.value)}
                className={INPUT_CLASS}
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="flex items-center gap-2 text-xs font-bold text-[#5A6478] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={annPinned}
                    onChange={(e) => setAnnPinned(e.target.checked)}
                    className="accent-teal-600"
                  />
                  Pin to Home
                </label>
                <select
                  value={annPriority}
                  onChange={(e) => setAnnPriority(e.target.value as 'normal' | 'important')}
                  className="px-3 py-1.5 rounded-xl bg-[#FAF6EE] border-2 border-[#E6DFD2] text-xs font-bold text-[#1E2433]"
                >
                  <option value="normal" className={OPTION_CLASS}>
                    Normal Priority
                  </option>
                  <option value="important" className={OPTION_CLASS}>
                    Important Alert
                  </option>
                </select>
              </div>
              <button
                type="submit"
                className="w-full py-2.5 rounded-2xl alley-btn-primary text-xs font-bold cursor-pointer"
              >
                Broadcast & Notify Users
              </button>
            </form>

            <div className="space-y-2">
              {scopedAnnouncements.map((a) => (
                <div key={a.id} className="alley-card p-3.5 flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-bold text-[#1E2433]">{a.title}</span>
                      {a.pinned && (
                        <span className="px-2 py-0.5 rounded-full bg-teal-100 text-teal-800 text-[10px] font-bold">
                          Pinned
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-[#5A6478] font-medium">{a.body}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => deleteAnnouncement(a.id)}
                    className="p-1.5 rounded-xl hover:bg-rose-50 text-[#7D8799] hover:text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-4">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!evTitle.trim()) return;
                await createEvent({
                  season_id: scopeSeasonId,
                  title: evTitle,
                  event_type: evType,
                  location: evLocation,
                  starts_at: new Date(evStarts).toISOString(),
                  description: evDesc,
                });
                setEvTitle('');
                setEvDesc('');
                notifyFeedback('Event created and invites sent!');
              }}
              className="alley-card p-4 space-y-3"
            >
              <h3 className="font-display font-bold text-base text-[#1E2433] flex items-center gap-2">
                <CalendarPlus className="h-4 w-4 text-emerald-600" />
                {scopeSeasonId ? 'Host Competition Event' : 'Host Club-Wide Event'}
              </h3>
              <input
                type="text"
                required
                placeholder="Event title"
                value={evTitle}
                onChange={(e) => setEvTitle(e.target.value)}
                className={INPUT_CLASS}
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={evType}
                  onChange={(e) => setEvType(e.target.value as EventType)}
                  className="px-3 py-2 rounded-2xl bg-[#FAF6EE] border-2 border-[#E6DFD2] text-xs font-bold text-[#1E2433]"
                >
                  <option value="league_night">League Night</option>
                  <option value="finals">Finals</option>
                  <option value="social">Social Hangout</option>
                  <option value="practice_session">Practice Session</option>
                </select>
                <input
                  type="text"
                  required
                  value={evLocation}
                  onChange={(e) => setEvLocation(e.target.value)}
                  className="px-3 py-2 rounded-2xl bg-[#FAF6EE] border-2 border-[#E6DFD2] text-xs font-semibold"
                />
              </div>
              <input
                type="datetime-local"
                required
                value={evStarts}
                onChange={(e) => setEvStarts(e.target.value)}
                className={INPUT_CLASS}
              />
              <textarea
                rows={2}
                placeholder="Event details…"
                value={evDesc}
                onChange={(e) => setEvDesc(e.target.value)}
                className={INPUT_CLASS}
              />
              <button
                type="submit"
                className="w-full py-2.5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-white text-xs font-bold shadow-[0_3px_0_#047857] cursor-pointer"
              >
                Send Event Invites 🎉
              </button>
            </form>

            <div className="space-y-2.5">
              {scopedEvents.map((ev) => (
                <div key={ev.id} className="alley-card p-3.5 flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-[#1E2433]">{ev.title}</div>
                    <div className="text-[11px] text-[#5A6478]">
                      {new Date(ev.starts_at).toLocaleString()} • {ev.location}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => deleteEvent(ev.id)}
                    className="p-1.5 rounded-xl hover:bg-rose-50 text-[#7D8799] hover:text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  };

  // =========================================================================
  // VIEW B: COMPETITION DETAIL WORKSPACE
  // =========================================================================
  if (selectedSeason) {
    const paidEntries = seasonEntries.filter((e) => e.payment_status === 'paid');
    const waivedEntries = seasonEntries.filter((e) => e.payment_status === 'waived');
    const unpaidEntries = seasonEntries.filter((e) => e.payment_status === 'unpaid');
    const collectedCents = paidEntries.length * selectedSeason.entry_fee_cents;

    const completedMatchesCount = seasonMatches.filter((m) => m.status === 'completed').length;
    const overdueMatchesCount = seasonMatches.filter(
      (m) => m.round_number < selectedSeason.current_round && m.status !== 'completed',
    ).length;

    const filteredEntries = seasonEntries.filter((e) =>
      feeFilter === 'all' ? true : e.payment_status === feeFilter,
    );

    const eligibleToAdd = state.profiles.filter(
      (p) => !seasonEntries.some((e) => e.player_id === p.id),
    );

    const filteredMatches = seasonMatches.filter((m) => {
      const isOverdue =
        m.round_number < selectedSeason.current_round && m.status !== 'completed';
      if (scheduleFilter === 'completed') return m.status === 'completed';
      if (scheduleFilter === 'overdue') return isOverdue;
      if (scheduleFilter === 'upcoming') return m.status !== 'completed' && !isOverdue;
      return true;
    });

    const matchesByRound = filteredMatches.reduce<Record<number, typeof filteredMatches>>(
      (acc, m) => {
        if (!acc[m.round_number]) acc[m.round_number] = [];
        acc[m.round_number].push(m);
        return acc;
      },
      {},
    );

    const getTeamName = (teamId: string) => {
      if (teamId === 'BYE') return 'BYE';
      if (teamId === 'TBD') return 'TBD';
      return (
        seasonTeams.find((t) => t.id === teamId)?.name ??
        state.teams.find((t) => t.id === teamId)?.name ??
        'TBD'
      );
    };

    const isKnockout =
      selectedSeason.competition_type === 'tournament' &&
      selectedSeason.tournament_format === 'knockout';
    const isStepladder =
      selectedSeason.competition_type === 'tournament' &&
      selectedSeason.tournament_format === 'shootout_stepladder';

    return (
      <div className="space-y-5">
        <div className="space-y-3">
          <button
            type="button"
            onClick={backToOverview}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-teal-700 hover:text-teal-600 cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to All Leagues & Tournaments
          </button>

          <div className="alley-card overflow-hidden">
            <div className="pin-stripe-bar" />
            <div className="p-5 flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full bg-teal-100 text-teal-800 border border-teal-200 text-[11px] font-bold capitalize">
                    {selectedSeason.competition_type || 'league'} • {selectedSeason.format} •{' '}
                    {selectedSeason.scoring_mode}
                  </span>
                  <span className="text-xs font-semibold text-[#5A6478]">
                    {selectedSeason.start_date} → {selectedSeason.end_date}
                  </span>
                </div>
                <h1 className="font-display font-bold text-2xl text-[#1E2433] mt-1.5">
                  {selectedSeason.name}
                </h1>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={selectedSeason.status}
                  onChange={(e) =>
                    updateSeason(selectedSeason.id, { status: e.target.value as SeasonStatus })
                  }
                  className="px-3 py-1.5 rounded-xl bg-[#FAF6EE] border-2 border-[#E6DFD2] text-xs font-bold text-[#1E2433]"
                >
                  <option value="registration">Registration</option>
                  <option value="active">Active</option>
                  <option value="completed">Completed</option>
                </select>

                <div className="inline-flex items-center rounded-xl bg-[#FAF6EE] border-2 border-[#E6DFD2] overflow-hidden text-xs">
                  <button
                    type="button"
                    onClick={() =>
                      updateSeason(selectedSeason.id, {
                        current_round: Math.max(1, selectedSeason.current_round - 1),
                      })
                    }
                    className="px-2.5 py-1.5 font-bold text-[#5A6478] hover:bg-[#EFE7DA] cursor-pointer"
                  >
                    −
                  </button>
                  <span className="px-2.5 py-1.5 font-bold text-teal-800 tabular-nums">
                    Rd {selectedSeason.current_round}/{selectedSeason.total_rounds}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      updateSeason(selectedSeason.id, {
                        current_round: Math.min(
                          selectedSeason.total_rounds,
                          selectedSeason.current_round + 1,
                        ),
                      })
                    }
                    className="px-2.5 py-1.5 font-bold text-[#5A6478] hover:bg-[#EFE7DA] cursor-pointer"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {feedback && (
          <div className="p-3.5 rounded-2xl bg-emerald-50 border-2 border-emerald-300 text-xs font-bold text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            <span>{feedback}</span>
          </div>
        )}

        {/* Inner Tabs */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 bg-white p-1.5 rounded-2xl border-2 border-[#E6DFD2] shadow-[0_3px_0_#E5DEC9]">
          {(
            [
              { id: 'players', label: 'Players & Fees' },
              { id: 'schedule', label: 'Draw, Matchups & Hype' },
              { id: 'comms', label: 'Broadcasts & Events' },
              { id: 'details', label: 'Scoring & Bonus Rules' },
            ] as { id: SeasonInnerTab; label: string }[]
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSeasonTab(t.id)}
              className={`py-2 px-2 rounded-xl text-xs font-bold cursor-pointer transition ${
                innerTab === t.id
                  ? 'bg-teal-500 text-white shadow-xs'
                  : 'text-[#5A6478] hover:text-[#1E2433]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* INNER TAB 1: PLAYERS & PAID STATUS */}
        {innerTab === 'players' && (
          <div className="space-y-4">
            <div className="alley-card p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: 'all', label: `All (${seasonEntries.length})` },
                      { id: 'paid', label: `Paid (${paidEntries.length})` },
                      { id: 'unpaid', label: `Unpaid (${unpaidEntries.length})` },
                      { id: 'waived', label: `Waived (${waivedEntries.length})` },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setFeeFilter(f.id)}
                      className={`px-3 py-1.5 rounded-full text-xs font-bold border-2 cursor-pointer ${
                        feeFilter === f.id
                          ? 'bg-teal-50 border-teal-400 text-teal-800'
                          : 'bg-[#FAF6EE] border-[#E6DFD2] text-[#5A6478]'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                  <span className="text-xs font-bold text-emerald-700 ml-2">
                    Collected: {formatCurrency(collectedCents, selectedSeason.currency)}
                  </span>
                </div>

                {eligibleToAdd.length > 0 && (
                  <div className="flex items-center gap-2">
                    <select
                      value={addPlayerId}
                      onChange={(e) => setAddPlayerId(e.target.value)}
                      className="px-3 py-1.5 rounded-xl bg-[#FAF6EE] border-2 border-[#E6DFD2] text-xs font-semibold"
                    >
                      <option value="">+ Add club bowler…</option>
                      {eligibleToAdd.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.display_name}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={!addPlayerId}
                      onClick={async () => {
                        if (!addPlayerId) return;
                        await adminAddPlayerToSeason(selectedSeason.id, addPlayerId);
                        setAddPlayerId('');
                        notifyFeedback('Bowler added!');
                      }}
                      className="px-3 py-1.5 rounded-xl alley-btn-primary text-xs font-bold cursor-pointer disabled:opacity-40"
                    >
                      Add
                    </button>
                  </div>
                )}
              </div>

              <div className="divide-y divide-[#EFE7DA]">
                {filteredEntries.map((entry) => {
                  const p = getProfile(entry.player_id);
                  const team = seasonTeams.find((t) => t.id === entry.team_id);
                  const draftNote =
                    noteDrafts[entry.id] !== undefined
                      ? noteDrafts[entry.id]
                      : entry.payment_note ?? '';
                  return (
                    <div
                      key={entry.id}
                      className="py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs"
                    >
                      <div className="flex items-center gap-3">
                        <Avatar profile={p} />
                        <div>
                          <div className="font-bold text-[#1E2433]">{p?.display_name ?? 'Player'}</div>
                          <div className="text-[#5A6478]">
                            Team: {team?.name ?? 'Unassigned'}
                          </div>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          placeholder="Payment note"
                          value={draftNote}
                          onChange={(e) =>
                            setNoteDrafts((prev) => ({ ...prev, [entry.id]: e.target.value }))
                          }
                          onBlur={() => {
                            if (draftNote !== (entry.payment_note ?? '')) {
                              updateEntryPayment(entry.id, entry.payment_status, draftNote);
                            }
                          }}
                          className="w-36 px-2.5 py-1.5 rounded-xl bg-[#FAF6EE] border-2 border-[#E6DFD2] text-xs"
                        />
                        {(['paid', 'unpaid', 'waived'] as PaymentStatus[]).map((st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() => updateEntryPayment(entry.id, st, draftNote)}
                            className={`px-2.5 py-1 rounded-xl font-bold capitalize cursor-pointer border-2 ${
                              entry.payment_status === st
                                ? st === 'paid' || st === 'waived'
                                  ? 'bg-emerald-500 text-white border-emerald-600'
                                  : 'bg-rose-500 text-white border-rose-600'
                                : 'bg-[#FAF6EE] text-[#5A6478] border-[#E6DFD2]'
                            }`}
                          >
                            {st}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => removeSeasonEntry(entry.id)}
                          className="p-1.5 rounded-xl hover:bg-rose-50 text-[#7D8799] hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* INNER TAB 2: SCHEDULE, MANUAL MATCHUP EDITOR (WITH WARNINGS) & HYPE */}
        {innerTab === 'schedule' && (
          <div className="space-y-4">
            <div className="alley-card p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: 'all', label: `All (${completedMatchesCount}/${seasonMatches.length})` },
                    { id: 'upcoming', label: 'Upcoming' },
                    { id: 'overdue', label: `Overdue (${overdueMatchesCount})` },
                    { id: 'completed', label: 'Completed' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setScheduleFilter(f.id)}
                    className={`px-3 py-1.5 rounded-full text-xs font-bold border-2 cursor-pointer ${
                      scheduleFilter === f.id
                        ? 'bg-teal-50 border-teal-400 text-teal-800'
                        : 'bg-[#FAF6EE] border-[#E6DFD2] text-[#5A6478]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap gap-2">
                {isStepladder && (
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await generateStepladder(selectedSeason.id);
                      notifyFeedback(
                        res.error || `Generated ${res.createdCount} Stepladder Finals matches!`,
                      );
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-rose-500 text-white text-xs font-bold cursor-pointer"
                  >
                    <Flame className="h-3.5 w-3.5" />
                    Generate Stepladder Finals
                  </button>
                )}
                <button
                  type="button"
                  onClick={async () => {
                    const res = await generateSeasonSchedule(selectedSeason.id);
                    if (res.error) notifyFeedback(res.error);
                    else notifyFeedback(`Generated ${res.createdCount} matches!`);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl alley-btn-primary text-xs font-bold cursor-pointer"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {isKnockout ? 'Generate Knockout Bracket' : 'Generate Round-Robin Draw'}
                </button>
              </div>
            </div>

            {Object.keys(matchesByRound).length === 0 ? (
              <div className="alley-card p-8 text-center text-xs text-[#5A6478]">
                No matches scheduled yet.
              </div>
            ) : (
              <div className="space-y-4">
                {Object.entries(matchesByRound).map(([roundStr, roundMatches]) => (
                  <div key={roundStr} className="alley-card overflow-hidden">
                    <div className="px-4 py-2.5 bg-[#FAF6EE] border-b-2 border-[#E6DFD2] flex items-center justify-between text-xs">
                      <span className="font-display font-bold text-teal-800">
                        {roundMatches[0]?.bracket_round || `Round ${roundStr}`}
                      </span>
                      <span className="text-[#5A6478] font-bold">
                        {roundMatches.length} matches
                      </span>
                    </div>

                    <div className="divide-y divide-[#EFE7DA]">
                      {roundMatches.map((m) => {
                        const isEditing = editingMatchId === m.id;
                        const isOverriding = overrideMatchId === m.id;
                        const hasBlockingError = matchupWarnings.some((w) => w.severity === 'error');

                        return (
                          <div key={m.id} className="p-4 space-y-3 text-xs">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                              <div>
                                <div className="font-display font-bold text-sm text-[#1E2433] flex items-center gap-2 flex-wrap">
                                  <span>
                                    {getTeamName(m.home_team_id)} VS {getTeamName(m.away_team_id)}
                                  </span>
                                  {m.is_hyped && (
                                    <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[10px] font-bold">
                                      🔥 Hyped on Feed
                                    </span>
                                  )}
                                  {(m.score_status === 'pending_confirmation' ||
                                    m.score_status === 'disputed') && (
                                    <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold uppercase">
                                      {m.score_status.replace('_', ' ')}
                                    </span>
                                  )}
                                </div>
                                <div className="text-[#5A6478] font-medium mt-0.5">
                                  {m.status === 'completed'
                                    ? `Final: ${m.home_total_pins} – ${m.away_total_pins} pins (${m.home_points}–${m.away_points} pts)`
                                    : m.scheduled_at
                                      ? `${new Date(m.scheduled_at).toLocaleString([], {
                                          month: 'short',
                                          day: 'numeric',
                                          hour: '2-digit',
                                          minute: '2-digit',
                                        })} • ${m.alley_name || 'Metro Lanes'}`
                                      : 'Unscheduled'}
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await hypeMatchToFeed(m.id);
                                    notifyFeedback('Match announced on Alley Feed & everyone notified! 🔥');
                                  }}
                                  className="px-2.5 py-1.5 rounded-xl bg-rose-50 border border-rose-200 hover:bg-rose-100 text-rose-700 font-bold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Flame className="h-3.5 w-3.5" />
                                  Hype to Feed
                                </button>

                                <button
                                  type="button"
                                  onClick={() => {
                                    if (isEditing) {
                                      setEditingMatchId(null);
                                    } else {
                                      setEditingMatchId(m.id);
                                      setEditHomeTeamId(m.home_team_id);
                                      setEditAwayTeamId(m.away_team_id);
                                    }
                                  }}
                                  className="px-2.5 py-1.5 rounded-xl bg-[#FAF6EE] border border-[#E6DFD2] hover:border-teal-400 text-[#1E2433] font-bold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Edit3 className="h-3.5 w-3.5" />
                                  Edit Matchup
                                </button>

                                <button
                                  type="button"
                                  onClick={() => {
                                    if (isOverriding) {
                                      setOverrideMatchId(null);
                                    } else {
                                      setOverrideMatchId(m.id);
                                      setOvHomePins(m.home_total_pins);
                                      setOvAwayPins(m.away_total_pins);
                                      setOvHomePts(m.home_points || 2);
                                      setOvAwayPts(m.away_points || 0);
                                    }
                                  }}
                                  className="px-2.5 py-1.5 rounded-xl bg-white border border-[#E6DFD2] hover:border-teal-400 text-[#5A6478] font-bold cursor-pointer"
                                >
                                  Set Score
                                </button>
                              </div>
                            </div>

                            {/* Manual Matchup Editor with Live Imbalance Warnings */}
                            {isEditing && (
                              <div className="p-3.5 rounded-2xl bg-[#FAF6EE] border-2 border-teal-200 space-y-3">
                                <div className="font-bold text-xs text-[#1E2433]">
                                  Swap Matched Teams / Players
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                  <div>
                                    <label className="block text-[10px] font-bold text-[#5A6478] mb-1">
                                      Home
                                    </label>
                                    <select
                                      value={editHomeTeamId}
                                      onChange={(e) => setEditHomeTeamId(e.target.value)}
                                      className="w-full px-3 py-1.5 rounded-xl bg-white border border-[#E6DFD2] text-xs font-bold"
                                    >
                                      {seasonTeams.map((t) => (
                                        <option key={t.id} value={t.id}>
                                          {t.name}
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                  <div>
                                    <label className="block text-[10px] font-bold text-[#5A6478] mb-1">
                                      Away
                                    </label>
                                    <select
                                      value={editAwayTeamId}
                                      onChange={(e) => setEditAwayTeamId(e.target.value)}
                                      className="w-full px-3 py-1.5 rounded-xl bg-white border border-[#E6DFD2] text-xs font-bold"
                                    >
                                      {seasonTeams.map((t) => (
                                        <option key={t.id} value={t.id}>
                                          {t.name}
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                </div>

                                {matchupWarnings.length > 0 && (
                                  <div className="space-y-1.5">
                                    {matchupWarnings.map((w, idx) => (
                                      <div
                                        key={`${w.code}-${idx}`}
                                        className={`p-2.5 rounded-xl border text-[11px] font-bold flex items-start gap-2 ${
                                          w.severity === 'error'
                                            ? 'bg-rose-50 border-rose-300 text-rose-800'
                                            : 'bg-amber-50 border-amber-300 text-amber-900'
                                        }`}
                                      >
                                        <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                                        <span>{w.message}</span>
                                      </div>
                                    ))}
                                  </div>
                                )}

                                <div className="flex justify-end gap-2">
                                  <button
                                    type="button"
                                    onClick={() => setEditingMatchId(null)}
                                    className="px-3 py-1.5 rounded-xl bg-white border border-[#E6DFD2] text-xs font-bold cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                  <button
                                    type="button"
                                    disabled={hasBlockingError}
                                    onClick={async () => {
                                      await updateMatchPairing(m.id, editHomeTeamId, editAwayTeamId);
                                      setEditingMatchId(null);
                                      notifyFeedback('Matchup updated!');
                                    }}
                                    className="px-3.5 py-1.5 rounded-xl alley-btn-primary text-xs font-bold cursor-pointer disabled:opacity-40"
                                  >
                                    {matchupWarnings.length > 0
                                      ? 'Confirm Anyway'
                                      : 'Save Matchup'}
                                  </button>
                                </div>
                              </div>
                            )}

                            {/* Admin Score Override */}
                            {isOverriding && (
                              <div className="p-3.5 rounded-2xl bg-[#FAF6EE] border-2 border-[#E6DFD2] flex flex-wrap items-end gap-2.5">
                                <div>
                                  <label className="block text-[10px] font-bold text-[#5A6478]">
                                    Home Pins
                                  </label>
                                  <input
                                    type="number"
                                    value={ovHomePins}
                                    onChange={(e) => setOvHomePins(Number(e.target.value))}
                                    className="w-20 px-2.5 py-1 rounded-xl bg-white border border-[#E6DFD2] text-xs font-bold"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[10px] font-bold text-[#5A6478]">
                                    Away Pins
                                  </label>
                                  <input
                                    type="number"
                                    value={ovAwayPins}
                                    onChange={(e) => setOvAwayPins(Number(e.target.value))}
                                    className="w-20 px-2.5 py-1 rounded-xl bg-white border border-[#E6DFD2] text-xs font-bold"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[10px] font-bold text-[#5A6478]">
                                    Home Pts
                                  </label>
                                  <input
                                    type="number"
                                    step="0.5"
                                    value={ovHomePts}
                                    onChange={(e) => setOvHomePts(Number(e.target.value))}
                                    className="w-20 px-2.5 py-1 rounded-xl bg-white border border-[#E6DFD2] text-xs font-bold"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[10px] font-bold text-[#5A6478]">
                                    Away Pts
                                  </label>
                                  <input
                                    type="number"
                                    step="0.5"
                                    value={ovAwayPts}
                                    onChange={(e) => setOvAwayPts(Number(e.target.value))}
                                    className="w-20 px-2.5 py-1 rounded-xl bg-white border border-[#E6DFD2] text-xs font-bold"
                                  />
                                </div>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await adminOverrideMatchScore(
                                      m.id,
                                      ovHomePins,
                                      ovAwayPins,
                                      ovHomePts,
                                      ovAwayPts,
                                    );
                                    setOverrideMatchId(null);
                                    notifyFeedback('Official score locked by Commissioner!');
                                  }}
                                  className="px-3.5 py-1.5 rounded-xl alley-btn-primary text-xs font-bold cursor-pointer"
                                >
                                  Lock Official Score
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* INNER TAB 3: SEASON COMMS */}
        {innerTab === 'comms' &&
          renderCommsSection(
            selectedSeason.id,
            `Scoped to "${selectedSeason.name}" (${seasonEntries.length} players).`,
          )}

        {/* INNER TAB 4: DETAILS & BONUS RULES */}
        {innerTab === 'details' && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await updateSeason(selectedSeason.id, {
                name: editName.trim() || selectedSeason.name,
                format: editFormat,
                scoring_mode: editScoring,
                handicap_basis: editBasis,
                handicap_percent: editScoring === 'handicap' ? editPct : 0,
                points_mode: editPointsMode,
                bonus_rules: editBonusRules,
                entry_fee_cents: Math.max(0, Math.round(editFeeDollars * 100)),
                total_rounds: editRounds,
                games_per_match: editGames,
                start_date: editStartDate,
                end_date: editEndDate,
                description: editDescription.trim() || undefined,
                prize_pool_notes: editPrizes.trim() || undefined,
              });
              notifyFeedback('Competition rules & bonus points updated!');
            }}
            className="alley-card p-5 space-y-4"
          >
            <h2 className="font-display font-bold text-base text-[#1E2433] flex items-center gap-2">
              <Settings className="h-4 w-4 text-teal-600" />
              Competition Settings & Bonus Rules
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-[#5A6478] mb-1">Name</label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#5A6478] mb-1">Points System</label>
                <select
                  value={editPointsMode}
                  onChange={(e) => setEditPointsMode(e.target.value as PointsMode)}
                  className={INPUT_CLASS}
                >
                  <option value="match_total">Match Total (2W / 1T / 0L)</option>
                  <option value="per_game_series">Per-Game + Series Bonus</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-[#5A6478] mb-1">Format</label>
                <select
                  value={editFormat}
                  onChange={(e) => setEditFormat(e.target.value as SeasonFormat)}
                  className={INPUT_CLASS}
                >
                  <option value="doubles">Doubles</option>
                  <option value="singles">Singles</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-[#5A6478] mb-1">Scoring Mode</label>
                <select
                  value={editScoring}
                  onChange={(e) => setEditScoring(e.target.value as ScoringMode)}
                  className={INPUT_CLASS}
                >
                  <option value="handicap">Handicap</option>
                  <option value="scratch">Scratch</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-[#5A6478] mb-1">Total Rounds</label>
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={editRounds}
                  onChange={(e) => setEditRounds(Number(e.target.value))}
                  className={INPUT_CLASS}
                />
              </div>
            </div>

            <div className="space-y-2 pt-2 border-t border-[#EFE7DA]">
              <div className="text-xs font-bold text-[#1E2433]">
                Bonus Point Rules (auto-awarded from games)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {editBonusRules.map((rule, idx) => (
                  <div
                    key={rule.id}
                    className={`p-2.5 rounded-2xl border-2 flex items-center justify-between gap-2 text-xs ${
                      rule.enabled
                        ? 'bg-teal-50/70 border-teal-200'
                        : 'bg-[#FAF6EE] border-[#E6DFD2] opacity-75'
                    }`}
                  >
                    <label className="flex items-center gap-2 font-bold text-[#1E2433] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={rule.enabled}
                        onChange={(e) =>
                          setEditBonusRules((prev) =>
                            prev.map((r, i) => (i === idx ? { ...r, enabled: e.target.checked } : r)),
                          )
                        }
                        className="accent-teal-600"
                      />
                      {rule.label}
                    </label>
                    <div className="flex items-center gap-1">
                      <span>+</span>
                      <input
                        type="number"
                        step="0.5"
                        min={0}
                        value={rule.points}
                        onChange={(e) =>
                          setEditBonusRules((prev) =>
                            prev.map((r, i) =>
                              i === idx ? { ...r, points: Number(e.target.value) } : r,
                            ),
                          )
                        }
                        className="w-14 px-2 py-1 rounded-lg bg-white border border-[#E6DFD2] text-xs font-bold text-center"
                      />
                      <span>pts</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl alley-btn-primary text-xs font-bold cursor-pointer"
            >
              <Save className="h-3.5 w-3.5" />
              Save Rules & Details
            </button>
          </form>
        )}
      </div>
    );
  }

  // =========================================================================
  // VIEW A: TOP-LEVEL COMMISH DESK
  // =========================================================================
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-bold uppercase tracking-wider mb-1">
            <Shield className="h-3 w-3" />
            Commish Desk
          </div>
          <h1 className="font-display font-bold text-2xl sm:text-3xl text-[#1E2433]">
            Club Control Center 🎳
          </h1>
          <p className="text-xs sm:text-sm text-[#5A6478] font-medium mt-0.5">
            Create leagues & tournaments, customize bonus rules, verify scores, and manage members.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowCreateSeason((v) => !v)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl alley-btn-primary text-xs font-bold cursor-pointer"
        >
          {showCreateSeason ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
          {showCreateSeason ? 'Close' : 'New League / Tournament'}
        </button>
      </div>

      {feedback && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border-2 border-emerald-300 text-xs font-bold text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          <span>{feedback}</span>
        </div>
      )}

      {/* CREATE LEAGUE OR TOURNAMENT FORM */}
      {showCreateSeason && (
        <form onSubmit={handleCreateSeason} className="alley-card !border-teal-300 p-5 space-y-4">
          <h2 className="font-display font-bold text-base text-[#1E2433] flex items-center gap-2">
            <PlusCircle className="h-4 w-4 text-teal-600" />
            Launch a New League or Tournament
          </h2>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setSCompType('league')}
              className={`p-3 rounded-2xl border-2 text-left text-xs font-bold cursor-pointer ${
                sCompType === 'league'
                  ? 'bg-teal-50 border-teal-500 text-teal-900'
                  : 'bg-[#FAF6EE] border-[#E6DFD2] text-[#5A6478]'
              }`}
            >
              🏆 Multi-Round League
              <div className="text-[11px] font-medium opacity-80">
                Round-robin schedule, points & bonus rules
              </div>
            </button>
            <button
              type="button"
              onClick={() => setSCompType('tournament')}
              className={`p-3 rounded-2xl border-2 text-left text-xs font-bold cursor-pointer ${
                sCompType === 'tournament'
                  ? 'bg-rose-50 border-rose-500 text-rose-900'
                  : 'bg-[#FAF6EE] border-[#E6DFD2] text-[#5A6478]'
              }`}
            >
              ⚔️ Tournament
              <div className="text-[11px] font-medium opacity-80">
                Knockout Bracket or Pinfall Shootout (+ Stepladder)
              </div>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-[#5A6478] mb-1">
                Competition Name
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Spring Thursday Doubles League"
                value={sName}
                onChange={(e) => setSName(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#5A6478] mb-1">Player Format</label>
              <select
                value={sFormat}
                onChange={(e) => setSFormat(e.target.value as SeasonFormat)}
                className={INPUT_CLASS}
              >
                <option value="doubles">Doubles (2-player teams)</option>
                <option value="singles">Singles (1v1)</option>
              </select>
            </div>

            {sCompType === 'tournament' ? (
              <div>
                <label className="block text-xs font-bold text-[#5A6478] mb-1">
                  Tournament Format
                </label>
                <select
                  value={sTournFormat}
                  onChange={(e) => setSTournFormat(e.target.value as TournamentFormat)}
                  className={INPUT_CLASS}
                >
                  <option value="knockout">Single-Elimination Knockout</option>
                  <option value="shootout">Pinfall Shootout</option>
                  <option value="shootout_stepladder">Shootout + Top-4 Stepladder</option>
                </select>
              </div>
            ) : (
              <div>
                <label className="block text-xs font-bold text-[#5A6478] mb-1">
                  Points Scoring Mode
                </label>
                <select
                  value={sPointsMode}
                  onChange={(e) => setSPointsMode(e.target.value as PointsMode)}
                  className={INPUT_CLASS}
                >
                  <option value="per_game_series">Per-Game + Series Bonus</option>
                  <option value="match_total">Match Total (Win / Tie / Loss)</option>
                </select>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-[#5A6478] mb-1">Handicap Mode</label>
              <select
                value={sScoring}
                onChange={(e) => setSScoring(e.target.value as ScoringMode)}
                className={INPUT_CLASS}
              >
                <option value="handicap">Handicap</option>
                <option value="scratch">Scratch</option>
              </select>
            </div>

            {sScoring === 'handicap' && (
              <div>
                <label className="block text-xs font-bold text-[#5A6478] mb-1">
                  Basis / %
                </label>
                <div className="flex gap-2">
                  <input
                    type="number"
                    value={sBasis}
                    onChange={(e) => setSBasis(Number(e.target.value))}
                    className={INPUT_CLASS}
                  />
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={sPct}
                    onChange={(e) => setSPct(Number(e.target.value))}
                    className={INPUT_CLASS}
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-[#5A6478] mb-1">Total Rounds</label>
              <input
                type="number"
                min={1}
                max={30}
                value={sRounds}
                onChange={(e) => setSRounds(Number(e.target.value))}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#5A6478] mb-1">Games / Match</label>
              <input
                type="number"
                min={1}
                max={5}
                value={sGames}
                onChange={(e) => setSGames(Number(e.target.value))}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#5A6478] mb-1">Entry Fee ($)</label>
              <input
                type="number"
                min={0}
                value={sFeeDollars}
                onChange={(e) => setSFeeDollars(Number(e.target.value))}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#5A6478] mb-1">Start Date</label>
              <input
                type="date"
                value={sStartDate}
                onChange={(e) => setSStartDate(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#5A6478] mb-1">End Date</label>
              <input
                type="date"
                value={sEndDate}
                onChange={(e) => setSEndDate(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
          </div>

          {sCompType === 'league' && (
            <div className="p-3.5 rounded-2xl bg-[#FAF6EE] border-2 border-[#E6DFD2] space-y-3">
              <div className="text-xs font-bold text-[#1E2433]">
                League Base Points & Bonus Rules
              </div>
              <div className="grid grid-cols-3 gap-2 text-xs">
                {sPointsMode === 'match_total' ? (
                  <>
                    <div>
                      <label className="block text-[10px] font-bold text-[#5A6478]">Win Pts</label>
                      <input
                        type="number"
                        step="0.5"
                        value={sPointsCfg.win}
                        onChange={(e) =>
                          setSPointsCfg((p) => ({ ...p, win: Number(e.target.value) }))
                        }
                        className="w-full px-2.5 py-1.5 rounded-xl bg-white border border-[#E6DFD2] font-bold"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-[#5A6478]">Tie Pts</label>
                      <input
                        type="number"
                        step="0.5"
                        value={sPointsCfg.tie}
                        onChange={(e) =>
                          setSPointsCfg((p) => ({ ...p, tie: Number(e.target.value) }))
                        }
                        className="w-full px-2.5 py-1.5 rounded-xl bg-white border border-[#E6DFD2] font-bold"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-[#5A6478]">Loss Pts</label>
                      <input
                        type="number"
                        step="0.5"
                        value={sPointsCfg.loss}
                        onChange={(e) =>
                          setSPointsCfg((p) => ({ ...p, loss: Number(e.target.value) }))
                        }
                        className="w-full px-2.5 py-1.5 rounded-xl bg-white border border-[#E6DFD2] font-bold"
                      />
                    </div>
                  </>
                ) : (
                  <>
                    <div>
                      <label className="block text-[10px] font-bold text-[#5A6478]">
                        Per-Game Win
                      </label>
                      <input
                        type="number"
                        step="0.5"
                        value={sPointsCfg.per_game_win}
                        onChange={(e) =>
                          setSPointsCfg((p) => ({ ...p, per_game_win: Number(e.target.value) }))
                        }
                        className="w-full px-2.5 py-1.5 rounded-xl bg-white border border-[#E6DFD2] font-bold"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-[#5A6478]">
                        Per-Game Tie
                      </label>
                      <input
                        type="number"
                        step="0.5"
                        value={sPointsCfg.per_game_tie}
                        onChange={(e) =>
                          setSPointsCfg((p) => ({ ...p, per_game_tie: Number(e.target.value) }))
                        }
                        className="w-full px-2.5 py-1.5 rounded-xl bg-white border border-[#E6DFD2] font-bold"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-[#5A6478]">
                        Series Bonus
                      </label>
                      <input
                        type="number"
                        step="0.5"
                        value={sPointsCfg.series_bonus}
                        onChange={(e) =>
                          setSPointsCfg((p) => ({ ...p, series_bonus: Number(e.target.value) }))
                        }
                        className="w-full px-2.5 py-1.5 rounded-xl bg-white border border-[#E6DFD2] font-bold"
                      />
                    </div>
                  </>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                {sBonusRules.map((rule, idx) => (
                  <button
                    key={rule.id}
                    type="button"
                    onClick={() =>
                      setSBonusRules((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, enabled: !r.enabled } : r)),
                      )
                    }
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold border cursor-pointer ${
                      rule.enabled
                        ? 'bg-teal-500 border-teal-600 text-white'
                        : 'bg-white border-[#E6DFD2] text-[#5A6478]'
                    }`}
                  >
                    {rule.label} (+{rule.points})
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={customRuleLabel}
                  onChange={(e) => setCustomRuleLabel(e.target.value)}
                  placeholder="Add custom bonus rule (e.g. 7-10 Picked Up)"
                  className="flex-1 min-w-[200px] px-3 py-1.5 rounded-xl bg-white border border-[#E6DFD2] text-xs"
                />
                <input
                  type="number"
                  step="0.5"
                  value={customRulePts}
                  onChange={(e) => setCustomRulePts(Number(e.target.value))}
                  className="w-20 px-2.5 py-1.5 rounded-xl bg-white border border-[#E6DFD2] text-xs font-bold"
                />
                <button
                  type="button"
                  onClick={addCustomRuleToCreate}
                  className="px-3 py-1.5 rounded-xl bg-white border-2 border-[#E6DFD2] text-xs font-bold cursor-pointer"
                >
                  + Add Rule
                </button>
              </div>
            </div>
          )}

          <button
            type="submit"
            className="px-5 py-2.5 rounded-2xl alley-btn-primary text-xs font-bold cursor-pointer"
          >
            Create & Open Workspace
          </button>
        </form>
      )}

      {/* COMPETITIONS DIRECTORY */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display font-bold text-base text-[#1E2433]">
            Leagues & Tournaments 🏆
          </h2>
          <span className="text-xs font-bold text-[#5A6478]">{state.seasons.length} total</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {state.seasons.map((s) => {
            const entries = state.seasonEntries.filter((e) => e.season_id === s.id);
            const paid = entries.filter((e) => e.payment_status === 'paid').length;
            const matches = state.matches.filter((m) => m.season_id === s.id);
            const doneMatches = matches.filter((m) => m.status === 'completed').length;

            return (
              <div key={s.id} className="alley-card hover:!border-teal-400 transition overflow-hidden">
                <div className="pin-stripe-bar" />
                <div className="p-5 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded-full bg-teal-100 text-teal-800 text-[10px] font-bold uppercase">
                          {s.competition_type || 'league'}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-[#FAF6EE] border border-[#E6DFD2] text-[10px] font-bold uppercase text-[#5A6478]">
                          {s.status}
                        </span>
                      </div>
                      <h3 className="font-display font-bold text-lg text-[#1E2433] mt-1">
                        {s.name}
                      </h3>
                    </div>
                    <span className="text-xs font-bold text-teal-700">
                      {s.entry_fee_cents > 0 ? formatCurrency(s.entry_fee_cents, s.currency) : 'Free'}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 p-2.5 rounded-2xl bg-[#FAF6EE] border border-[#E6DFD2] text-xs">
                    <div>
                      <div className="text-[10px] font-bold text-[#5A6478]">Players</div>
                      <div className="font-bold">{paid}/{entries.length} paid</div>
                    </div>
                    <div>
                      <div className="text-[10px] font-bold text-[#5A6478]">Matches</div>
                      <div className="font-bold">{doneMatches}/{matches.length} done</div>
                    </div>
                    <div>
                      <div className="text-[10px] font-bold text-[#5A6478]">Scoring</div>
                      <div className="font-bold capitalize">{s.scoring_mode}</div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex gap-1.5 text-[11px]">
                      <button
                        type="button"
                        onClick={() => openSeason(s.id, 'players')}
                        className="px-2.5 py-1 rounded-xl bg-[#FAF6EE] border border-[#E6DFD2] font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <DollarSign className="h-3 w-3 text-emerald-600" /> Players
                      </button>
                      <button
                        type="button"
                        onClick={() => openSeason(s.id, 'schedule')}
                        className="px-2.5 py-1 rounded-xl bg-[#FAF6EE] border border-[#E6DFD2] font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Calendar className="h-3 w-3 text-teal-600" /> Draw & Hype
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => openSeason(s.id, 'players')}
                      className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl alley-btn-primary text-xs font-bold cursor-pointer"
                    >
                      Manage <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* GLOBAL ADMIN: MEMBERS & INVITES / SCORE DISPUTES / BROADCASTS */}
      <section className="space-y-4 pt-4 border-t-2 border-[#E6DFD2]">
        <div className="flex flex-wrap gap-1.5 bg-white p-1.5 rounded-2xl border-2 border-[#E6DFD2] shadow-[0_3px_0_#E5DEC9] max-w-xl">
          {(
            [
              { id: 'members', label: `Members & Invites (${state.profiles.length})` },
              { id: 'disputes', label: `Score Queue (${pendingScoreMatches.length})` },
              { id: 'global_comms', label: 'Club Broadcasts' },
            ] as { id: OverviewGlobalTab; label: string }[]
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setOverviewGlobalTab(t.id)}
              className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold cursor-pointer ${
                overviewGlobalTab === t.id
                  ? 'bg-teal-500 text-white shadow-xs'
                  : 'text-[#5A6478]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {overviewGlobalTab === 'members' && (
          <div className="space-y-4">
            {/* Invite Bowlers Card */}
            <div className="alley-card p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display font-bold text-base text-[#1E2433] flex items-center gap-2">
                  <UserPlus className="h-4 w-4 text-teal-600" />
                  Invite New Bowlers
                </h3>
                <button
                  type="button"
                  onClick={async () => {
                    const inv = await createClubInvite();
                    navigator.clipboard?.writeText(
                      `${window.location.origin}/?invite=${inv.code}`,
                    );
                    notifyFeedback(`Created & copied invite link (code ${inv.code})!`);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-teal-50 border border-teal-200 text-teal-800 text-xs font-bold cursor-pointer"
                >
                  <Link2 className="h-3.5 w-3.5" />
                  Generate Shareable Invite Link
                </button>
              </div>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const res = await inviteUserByEmail(inviteEmail, inviteName);
                  if (!res.ok) {
                    notifyFeedback(res.error || 'Could not send invite.');
                  } else {
                    setInviteEmail('');
                    setInviteName('');
                    notifyFeedback('Club invite sent!');
                  }
                }}
                className="flex flex-wrap items-center gap-2"
              >
                <input
                  type="email"
                  required
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="bowler@email.com"
                  className="flex-1 min-w-[180px] px-3 py-2 rounded-xl bg-[#FAF6EE] border-2 border-[#E6DFD2] text-xs font-semibold"
                />
                <input
                  type="text"
                  value={inviteName}
                  onChange={(e) => setInviteName(e.target.value)}
                  placeholder="Name (optional)"
                  className="w-40 px-3 py-2 rounded-xl bg-[#FAF6EE] border-2 border-[#E6DFD2] text-xs font-semibold"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl alley-btn-primary text-xs font-bold cursor-pointer"
                >
                  <Mail className="h-3.5 w-3.5" /> Send Email Invite
                </button>
              </form>

              {state.clubInvites.filter((i) => i.status === 'pending').length > 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {state.clubInvites
                    .filter((i) => i.status === 'pending')
                    .map((inv) => (
                      <div
                        key={inv.id}
                        className="px-2.5 py-1 rounded-xl bg-[#FAF6EE] border border-[#E6DFD2] text-[11px] font-bold flex items-center gap-2"
                      >
                        <span>
                          {inv.code}
                          {inv.email ? ` (${inv.email})` : ''}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(
                              `${window.location.origin}/?invite=${inv.code}`,
                            );
                            setCopiedCode(inv.code);
                            notifyFeedback('Copied invite link!');
                            setTimeout(() => setCopiedCode(null), 1500);
                          }}
                          className="text-teal-700 cursor-pointer"
                          title="Copy invite link"
                        >
                          {copiedCode === inv.code ? (
                            <Check className="h-3 w-3" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => revokeClubInvite(inv.id)}
                          className="text-rose-500 cursor-pointer"
                          title="Revoke invite"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                </div>
              )}
            </div>

            {/* Member Directory with Role Toggle & Delete */}
            <div className="alley-card p-4 space-y-3">
              <h3 className="font-display font-bold text-base text-[#1E2433]">
                Club Members & Commissioners
              </h3>
              <div className="divide-y divide-[#EFE7DA]">
                {state.profiles.map((p) => (
                  <div
                    key={p.id}
                    className="py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs"
                  >
                    <div className="flex items-center gap-2.5">
                      <Avatar profile={p} size="sm" />
                      <div>
                        <div className="font-bold text-[#1E2433]">{p.display_name}</div>
                        <div className="text-[#5A6478] font-medium">{p.email}</div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={p.id === currentUser.id}
                        onClick={() => toggleAdminRole(p.id)}
                        className={`px-3 py-1.5 rounded-xl font-bold border-2 cursor-pointer disabled:opacity-50 ${
                          p.role === 'admin'
                            ? 'bg-rose-50 text-rose-700 border-rose-200'
                            : 'bg-[#FAF6EE] text-[#5A6478] border-[#E6DFD2]'
                        }`}
                      >
                        {p.role === 'admin' ? 'Commissioner' : 'Make Commish'}
                      </button>

                      {p.id !== currentUser.id &&
                        (confirmDeleteUserId === p.id ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={async () => {
                                const res = await deleteUser(p.id);
                                setConfirmDeleteUserId(null);
                                notifyFeedback(res.ok ? `Removed ${p.display_name}` : res.error || 'Error');
                              }}
                              className="px-2.5 py-1.5 rounded-xl bg-rose-500 text-white font-bold cursor-pointer"
                            >
                              Confirm Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteUserId(null)}
                              className="px-2 py-1.5 rounded-xl bg-[#FAF6EE] text-[#5A6478] font-bold cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteUserId(p.id)}
                            className="p-1.5 rounded-xl hover:bg-rose-50 text-[#7D8799] hover:text-rose-600 cursor-pointer"
                            title="Delete user"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {overviewGlobalTab === 'disputes' && (
          <div className="alley-card p-4 space-y-3">
            <h3 className="font-display font-bold text-base text-[#1E2433]">
              Pending & Flagged Score Confirmations
            </h3>
            {pendingScoreMatches.length === 0 ? (
              <p className="text-xs text-[#5A6478]">No pending or disputed scores right now!</p>
            ) : (
              <div className="space-y-2.5">
                {pendingScoreMatches.map((m) => {
                  const season = state.seasons.find((s) => s.id === m.season_id);
                  const hName = state.teams.find((t) => t.id === m.home_team_id)?.name ?? 'Home';
                  const aName = state.teams.find((t) => t.id === m.away_team_id)?.name ?? 'Away';
                  return (
                    <div
                      key={m.id}
                      className="p-3 rounded-2xl bg-[#FAF6EE] border-2 border-[#E6DFD2] flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <div className="font-bold text-[#1E2433]">
                          {season?.name} • R{m.round_number}: {hName} ({m.home_total_pins}) vs{' '}
                          {aName} ({m.away_total_pins})
                        </div>
                        <div className="text-[#5A6478] capitalize">
                          Status: {m.score_status?.replace('_', ' ')}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await confirmMatchScores(m.id);
                          notifyFeedback('Match score approved & locked!');
                        }}
                        className="px-3 py-1.5 rounded-xl bg-emerald-500 text-white font-bold cursor-pointer"
                      >
                        Approve & Lock
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {overviewGlobalTab === 'global_comms' &&
          renderCommsSection(null, 'Club-wide broadcast — notifies every member.')}
      </section>
    </div>
  );
};
