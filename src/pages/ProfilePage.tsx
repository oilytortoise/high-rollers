import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  Award,
  Camera,
  ChevronDown,
  ChevronUp,
  Download,
  Eye,
  EyeOff,
  Lock,
  LogOut,
  Pin,
  RotateCcw,
  Save,
  Share2,
  ShieldCheck,
  Sparkles,
  Swords,
  Trophy,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAppData } from '@/context/AppDataContext';
import { computePlayerStats, isOfficialGame } from '@/lib/bowling';
import { evaluatePlayerAchievements } from '@/lib/achievements';
import { Avatar } from '@/components/Avatar';
import { BowlerLink } from '@/components/BowlerLink';
import { HeadToHeadBadge } from '@/components/HeadToHeadBadge';
import { InviteMatchModal } from '@/components/InviteMatchModal';
import { ScorecardGrid } from '@/components/ScorecardGrid';
import type { ChallengeMode, Handedness, PrivacySettings } from '@/types/database';

type ProfileTab = 'achievements' | 'competitions' | 'history' | 'following' | 'settings';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const DEFAULT_PRIVACY: PrivacySettings = {
  official_stats: true,
  practice_stats: false,
  game_history: true,
  achievements: true,
  leagues: true,
};

export const ProfilePage: React.FC = () => {
  const {
    state,
    currentUser,
    isDemoMode,
    getProfile,
    updateProfile,
    updatePrivacySettings,
    updatePinnedAchievements,
    createFeedPost,
    toggleFollow,
    uploadMediaFile,
    resetDemoData,
    signOut,
  } = useAppData();

  const { userId } = useParams<{ userId?: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = (searchParams.get('tab') as ProfileTab) || 'achievements';

  const targetProfile = userId ? getProfile(userId) ?? currentUser : currentUser;
  const isOwnProfile = Boolean(currentUser && targetProfile && currentUser.id === targetProfile.id);

  const [activeTab, setActiveTab] = useState<ProfileTab>(
    ['achievements', 'competitions', 'history', 'following', 'settings'].includes(initialTab)
      ? initialTab
      : 'achievements',
  );
  const [historyFilter, setHistoryFilter] = useState<'all' | 'official' | 'practice'>('all');
  const [expandedGameId, setExpandedGameId] = useState<string | null>(null);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteMode, setInviteMode] = useState<ChallengeMode>('competitive');
  const [sharedBadgeMsg, setSharedBadgeMsg] = useState<string | null>(null);

  // Settings form
  const [displayName, setDisplayName] = useState(currentUser?.display_name ?? '');
  const [nickname, setNickname] = useState(currentUser?.nickname ?? '');
  const [handedness, setHandedness] = useState<Handedness>(currentUser?.handedness ?? 'right');
  const [favoriteBall, setFavoriteBall] = useState(currentUser?.favorite_ball ?? '');
  const [homeAlley, setHomeAlley] = useState(currentUser?.home_alley ?? 'Metro Lanes');
  const [bio, setBio] = useState(currentUser?.bio ?? '');
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    if (!currentUser) return;
    setDisplayName(currentUser.display_name);
    setNickname(currentUser.nickname ?? '');
    setHandedness(currentUser.handedness);
    setFavoriteBall(currentUser.favorite_ball ?? '');
    setHomeAlley(currentUser.home_alley ?? 'Metro Lanes');
    setBio(currentUser.bio ?? '');
  }, [currentUser]);

  useEffect(() => {
    if (!isOwnProfile && activeTab === 'settings') {
      setActiveTab('achievements');
    }
  }, [isOwnProfile, activeTab]);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const activeSeason =
    state.seasons.find((s) => s.status === 'active') ?? state.seasons[0] ?? null;

  const stats = useMemo(
    () =>
      targetProfile
        ? computePlayerStats(targetProfile.id, state.games, activeSeason, state.challenges)
        : null,
    [targetProfile, state.games, activeSeason, state.challenges],
  );

  const achievements = useMemo(
    () => (targetProfile ? evaluatePlayerAchievements(targetProfile.id, state) : []),
    [targetProfile, state],
  );

  const privacy: PrivacySettings = {
    ...DEFAULT_PRIVACY,
    ...(targetProfile?.privacy_settings ?? {}),
  };

  const canSee = (key: keyof PrivacySettings) => isOwnProfile || privacy[key];

  const allUserGames = useMemo(
    () => state.games.filter((g) => g.player_id === targetProfile?.id),
    [state.games, targetProfile?.id],
  );

  const visibleGames = useMemo(
    () =>
      allUserGames
        .filter((g) => {
          if (historyFilter === 'official') return isOfficialGame(g);
          if (historyFilter === 'practice') return g.game_type === 'practice';
          return true;
        })
        .sort((a, b) => new Date(b.played_at).getTime() - new Date(a.played_at).getTime()),
    [allUserGames, historyFilter],
  );

  const barChartData = useMemo(
    () =>
      [...visibleGames]
        .slice(0, 10)
        .reverse()
        .map((g) => ({
          date: new Date(g.played_at).toLocaleDateString([], { month: 'short', day: 'numeric' }),
          scratch: g.scratch_score,
        })),
    [visibleGames],
  );

  const followingSet = useMemo(
    () =>
      new Set(
        state.follows
          .filter((f) => f.follower_id === currentUser?.id)
          .map((f) => f.following_id),
      ),
    [state.follows, currentUser?.id],
  );

  const userCompetitions = useMemo(() => {
    if (!targetProfile) return [];
    const entryIds = new Set(
      state.seasonEntries.filter((e) => e.player_id === targetProfile.id).map((e) => e.season_id),
    );
    return state.seasons.filter((s) => entryIds.has(s.id));
  }, [targetProfile, state.seasonEntries, state.seasons]);

  const pinnedIds = targetProfile?.pinned_achievements ?? [];
  const pinnedShowcase = achievements.filter((a) => pinnedIds.includes(a.id) && a.unlocked);

  const changeTab = (tab: ProfileTab) => {
    setActiveTab(tab);
    setSearchParams({ tab });
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !isOwnProfile) return;
    const url = await uploadMediaFile('avatars', file);
    await updateProfile({ avatar_url: url });
  };

  const handleTogglePin = async (achievementId: string) => {
    if (!isOwnProfile) return;
    const exists = pinnedIds.includes(achievementId);
    const next = exists
      ? pinnedIds.filter((id) => id !== achievementId)
      : [...pinnedIds.slice(0, 3), achievementId];
    await updatePinnedAchievements(next);
  };

  const handleShareAchievement = async (achievementId: string) => {
    const ach = achievements.find((a) => a.id === achievementId);
    if (!ach) return;
    await createFeedPost({
      post_type: 'achievement',
      content: `Unlocked ${ach.emoji} ${ach.title}! ${ach.description}`,
      achievement_id: ach.id,
    });
    setSharedBadgeMsg(`Shared "${ach.title}" to the Alley Feed!`);
    setTimeout(() => setSharedBadgeMsg(null), 2500);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateProfile({
      display_name: displayName.trim() || currentUser?.display_name,
      nickname: nickname.trim() || undefined,
      handedness,
      favorite_ball: favoriteBall.trim() || undefined,
      home_alley: homeAlley.trim() || 'Metro Lanes',
      bio: bio.trim() || undefined,
    });
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2000);
  };

  if (!targetProfile || !stats) {
    return (
      <div className="alley-card p-8 text-center text-sm text-[#5A6478]">
        Bowler profile not found.
      </div>
    );
  }

  const isFollowingTarget = currentUser ? followingSet.has(targetProfile.id) : false;

  return (
    <div className="space-y-5">
      {/* Header Card */}
      <section className="alley-card overflow-hidden">
        <div className="pin-stripe-bar" />
        <div className="p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="relative">
              <Avatar profile={targetProfile} size="lg" />
              {isOwnProfile && (
                <label
                  title="Upload Profile Photo"
                  className="absolute -bottom-1 -right-1 h-7 w-7 rounded-full bg-teal-500 text-white border-2 border-white flex items-center justify-center cursor-pointer hover:bg-teal-600 shadow-xs"
                >
                  <Camera className="h-3.5 w-3.5" />
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleAvatarUpload}
                    className="hidden"
                  />
                </label>
              )}
            </div>

            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="font-display font-bold text-2xl text-[#1E2433]">
                  {targetProfile.display_name}
                </h1>
                {targetProfile.nickname && (
                  <span className="px-2.5 py-0.5 rounded-full bg-teal-100 text-teal-800 border border-teal-200 text-[11px] font-bold">
                    “{targetProfile.nickname}”
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                <span className="px-2 py-0.5 rounded-full bg-[#FAF6EE] border border-[#E6DFD2] text-[11px] font-bold text-[#5A6478] capitalize">
                  {targetProfile.handedness.replace('_', '-')} handed
                </span>
                <span className="px-2 py-0.5 rounded-full bg-[#FAF6EE] border border-[#E6DFD2] text-[11px] font-bold text-[#5A6478]">
                  🎳 {targetProfile.favorite_ball || 'House ball'}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-[#FAF6EE] border border-[#E6DFD2] text-[11px] font-bold text-[#5A6478]">
                  📍 {targetProfile.home_alley || 'Metro Lanes'}
                </span>
              </div>
              {targetProfile.bio && (
                <p className="text-xs text-[#5A6478] font-medium mt-2 max-w-xl">
                  {targetProfile.bio}
                </p>
              )}
            </div>
          </div>

          {!isOwnProfile && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => toggleFollow(targetProfile.id)}
                className={`px-3 py-2 rounded-2xl text-xs font-bold border-2 cursor-pointer flex items-center gap-1.5 ${
                  isFollowingTarget
                    ? 'bg-teal-50 border-teal-300 text-teal-800'
                    : 'bg-white border-[#E6DFD2] text-[#1E2433]'
                }`}
              >
                {isFollowingTarget ? (
                  <>
                    <UserCheck className="h-3.5 w-3.5" /> Following
                  </>
                ) : (
                  <>
                    <UserPlus className="h-3.5 w-3.5" /> Follow
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setInviteMode('practice');
                  setInviteOpen(true);
                }}
                className="px-3 py-2 rounded-2xl bg-sky-50 border-2 border-sky-200 hover:bg-sky-100 text-sky-800 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5" /> Invite Practice
              </button>
              <button
                type="button"
                onClick={() => {
                  setInviteMode('competitive');
                  setInviteOpen(true);
                }}
                className="px-3.5 py-2 rounded-2xl alley-btn-primary text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Swords className="h-3.5 w-3.5" /> Challenge Match
              </button>
            </div>
          )}
        </div>

        {/* Showcase Badges Strip */}
        {canSee('achievements') && pinnedShowcase.length > 0 && (
          <div className="px-5 pb-4 flex flex-wrap items-center gap-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#5A6478]">
              Showcase:
            </span>
            {pinnedShowcase.map((a) => (
              <span
                key={a.id}
                className="px-2.5 py-1 rounded-full bg-[#FAF6EE] border border-[#E6DFD2] text-xs font-bold text-[#1E2433]"
              >
                {a.emoji} {a.title}
              </span>
            ))}
          </div>
        )}
      </section>

      {!isOwnProfile && (
        <HeadToHeadBadge
          opponentId={targetProfile.id}
          opponentName={targetProfile.display_name}
          variant="card"
        />
      )}

      {/* Official vs Practice Stat Summary */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {canSee('official_stats') ? (
          <>
            <div className="alley-card p-3.5">
              <div className="text-[11px] font-bold text-teal-800 flex items-center gap-1">
                <ShieldCheck className="h-3.5 w-3.5" /> Official Avg
              </div>
              <div className="font-display font-bold text-2xl text-[#1E2433] tabular-nums mt-0.5">
                {stats.officialAverage || '—'}
              </div>
              <div className="text-[10px] text-[#5A6478] font-medium">
                {stats.officialGamesCount} official games
              </div>
            </div>
            <div className="alley-card p-3.5">
              <div className="text-[11px] font-bold text-[#5A6478]">Handicap</div>
              <div className="font-display font-bold text-2xl text-teal-700 tabular-nums mt-0.5">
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
            <div className="alley-card p-3.5">
              <div className="text-[11px] font-bold text-[#5A6478]">Strike / Spare</div>
              <div className="font-display font-bold text-2xl text-[#1E2433] tabular-nums mt-0.5">
                {stats.strikePct}% / {stats.sparePct}%
              </div>
              <div className="text-[10px] text-[#5A6478] font-medium">
                High Series: {stats.highSeries || '—'}
              </div>
            </div>
          </>
        ) : (
          <div className="col-span-3 alley-card p-4 flex items-center gap-2 text-xs font-semibold text-[#5A6478]">
            <Lock className="h-4 w-4" />
            {targetProfile.display_name} keeps their Official Stats private.
          </div>
        )}

        {canSee('practice_stats') ? (
          <div className="alley-card p-3.5">
            <div className="text-[11px] font-bold text-sky-700">Practice Avg</div>
            <div className="font-display font-bold text-2xl text-sky-700 tabular-nums mt-0.5">
              {stats.practiceAverage || '—'}
            </div>
            <div className="text-[10px] text-[#5A6478] font-medium">
              {stats.practiceGamesCount} casual games
            </div>
          </div>
        ) : (
          <div className="alley-card p-3.5 flex items-center gap-2 text-[11px] font-semibold text-[#5A6478]">
            <EyeOff className="h-3.5 w-3.5 shrink-0" />
            Practice stats private
          </div>
        )}
      </div>

      {isOwnProfile &&
        (stats.handicapStatus === 'expiring_soon' || stats.handicapStatus === 'expired') && (
          <div
            className={`p-3.5 rounded-2xl border-2 flex flex-wrap items-center justify-between gap-3 text-xs font-bold ${
              stats.handicapStatus === 'expired'
                ? 'bg-rose-50 border-rose-200 text-rose-800'
                : 'bg-amber-50 border-amber-200 text-amber-900'
            }`}
          >
            <span>
              {stats.handicapStatus === 'expired'
                ? 'Your official handicap reset after 3+ months without rated matches. Play 3 competitive 3-game matches to re-establish it!'
                : `Your +${stats.currentHandicap} handicap resets in ${stats.daysUntilHandicapReset} day${stats.daysUntilHandicapReset === 1 ? '' : 's'}! Play a league, tournament, or 3-game competitive match to keep it active.`}
            </span>
            <button
              type="button"
              onClick={() => {
                setInviteMode('competitive');
                setInviteOpen(true);
              }}
              className="px-3 py-1.5 rounded-xl alley-btn-primary text-xs font-bold cursor-pointer"
            >
              Book Rated Match
            </button>
          </div>
        )}

      {sharedBadgeMsg && (
        <div className="p-3 rounded-2xl bg-emerald-50 border-2 border-emerald-200 text-xs font-bold text-emerald-800">
          {sharedBadgeMsg}
        </div>
      )}

      {/* Profile Tabs */}
      <div className="flex flex-wrap gap-1.5 bg-white p-1.5 rounded-2xl border-2 border-[#E6DFD2] shadow-[0_3px_0_#E5DEC9]">
        {(
          [
            { id: 'achievements', label: 'Achievements 🏅' },
            { id: 'competitions', label: 'Leagues' },
            { id: 'history', label: 'Score History' },
            ...(isOwnProfile
              ? [
                  { id: 'following', label: 'Following' },
                  { id: 'settings', label: 'Privacy & Settings' },
                ]
              : []),
          ] as { id: ProfileTab; label: string }[]
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => changeTab(tab.id)}
            className={`flex-1 min-w-[110px] py-2 px-3 rounded-xl text-xs font-bold cursor-pointer transition ${
              activeTab === tab.id
                ? 'bg-teal-500 text-white shadow-xs'
                : 'text-[#5A6478] hover:text-[#1E2433]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB: ACHIEVEMENTS */}
      {activeTab === 'achievements' &&
        (canSee('achievements') ? (
          <div className="alley-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display font-bold text-base text-[#1E2433] flex items-center gap-2">
                  <Award className="h-4 w-4 text-teal-600" />
                  Trophy Case ({achievements.filter((a) => a.unlocked).length} / {achievements.length})
                </h2>
                {isOwnProfile && (
                  <p className="text-xs text-[#5A6478]">
                    Pin up to 4 unlocked achievements to showcase on your profile card, or share them to the feed!
                  </p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {achievements.map((a) => {
                const isPinned = pinnedIds.includes(a.id);
                return (
                  <div
                    key={a.id}
                    className={`p-3.5 rounded-2xl border-2 space-y-2 ${
                      a.unlocked
                        ? 'bg-[#FAF6EE] border-teal-200'
                        : 'bg-[#FAF6EE]/40 border-[#E6DFD2] opacity-70'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span className="text-2xl">{a.emoji}</span>
                        <div>
                          <div className="font-display font-bold text-sm text-[#1E2433]">
                            {a.title}
                          </div>
                          <div className="text-[10px] uppercase font-bold text-teal-700">
                            {a.tier} • {a.unlocked ? 'Unlocked' : a.progressLabel}
                          </div>
                        </div>
                      </div>
                    </div>
                    <p className="text-[11px] text-[#5A6478] font-medium">{a.description}</p>
                    <div className="h-1.5 rounded-full bg-white border border-[#E6DFD2] overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          a.unlocked ? 'bg-emerald-500' : 'bg-teal-400'
                        }`}
                        style={{ width: `${a.progress}%` }}
                      />
                    </div>
                    {isOwnProfile && a.unlocked && (
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => handleTogglePin(a.id)}
                          className={`px-2 py-1 rounded-lg text-[10px] font-bold border flex items-center gap-1 cursor-pointer ${
                            isPinned
                              ? 'bg-teal-500 border-teal-600 text-white'
                              : 'bg-white border-[#E6DFD2] text-[#5A6478]'
                          }`}
                        >
                          <Pin className="h-3 w-3" /> {isPinned ? 'Pinned' : 'Pin'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleShareAchievement(a.id)}
                          className="px-2 py-1 rounded-lg text-[10px] font-bold bg-white border border-[#E6DFD2] text-teal-700 hover:bg-teal-50 flex items-center gap-1 cursor-pointer"
                        >
                          <Share2 className="h-3 w-3" /> Share
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="alley-card p-8 text-center text-xs font-semibold text-[#5A6478] flex flex-col items-center gap-2">
            <Lock className="h-5 w-5" />
            Achievements are hidden by {targetProfile.display_name}’s privacy settings.
          </div>
        ))}

      {/* TAB: COMPETITIONS */}
      {activeTab === 'competitions' &&
        (canSee('leagues') ? (
          <div className="alley-card p-5 space-y-3">
            <h2 className="font-display font-bold text-base text-[#1E2433] flex items-center gap-2">
              <Trophy className="h-4 w-4 text-teal-600" />
              Leagues & Tournaments ({userCompetitions.length})
            </h2>
            {userCompetitions.length === 0 ? (
              <p className="text-xs text-[#5A6478]">Not currently entered in any leagues or tournaments.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {userCompetitions.map((s) => (
                  <Link
                    key={s.id}
                    to={`/compete?seasonId=${s.id}`}
                    className="p-3.5 rounded-2xl bg-[#FAF6EE] border-2 border-[#E6DFD2] hover:border-teal-400 flex items-center justify-between gap-2"
                  >
                    <div>
                      <div className="font-display font-bold text-sm text-[#1E2433]">{s.name}</div>
                      <div className="text-[11px] text-[#5A6478] capitalize">
                        {s.competition_type || 'league'} • {s.format} • {s.status}
                      </div>
                    </div>
                    <span className="text-xs font-bold text-teal-700">View →</span>
                  </Link>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="alley-card p-8 text-center text-xs font-semibold text-[#5A6478] flex flex-col items-center gap-2">
            <Lock className="h-5 w-5" />
            League participation is hidden by {targetProfile.display_name}’s privacy settings.
          </div>
        ))}

      {/* TAB: HISTORY */}
      {activeTab === 'history' &&
        (canSee('game_history') ? (
          <div className="space-y-4">
            <div className="alley-card p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display font-bold text-base text-[#1E2433]">
                  Recent Games ({visibleGames.length})
                </h2>
                <div className="flex gap-1 bg-[#FAF6EE] p-1 rounded-xl border border-[#E6DFD2] text-xs font-bold">
                  {(['all', 'official', 'practice'] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setHistoryFilter(f)}
                      className={`px-2.5 py-1 rounded-lg capitalize cursor-pointer ${
                        historyFilter === f ? 'bg-teal-500 text-white' : 'text-[#5A6478]'
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>

              {barChartData.length > 0 && (
                <div className="h-44 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={barChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#EDE5D8" />
                      <XAxis dataKey="date" tick={{ fill: '#5A6478', fontSize: 11 }} />
                      <YAxis domain={[0, 300]} tick={{ fill: '#5A6478', fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="scratch" fill="#14B8A6" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="space-y-2.5">
              {visibleGames.map((g) => {
                const expanded = expandedGameId === g.id;
                return (
                  <div key={g.id} className="alley-card p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-display font-bold text-xl text-[#1E2433] tabular-nums">
                            {g.scratch_score}
                          </span>
                          {g.handicap_applied > 0 && (
                            <span className="text-xs font-bold text-teal-700">
                              +{g.handicap_applied} hcp = {g.total_score}
                            </span>
                          )}
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                              isOfficialGame(g)
                                ? 'bg-teal-100 text-teal-800'
                                : 'bg-sky-100 text-sky-800'
                            }`}
                          >
                            {isOfficialGame(g) ? 'Official' : 'Practice'}
                          </span>
                        </div>
                        <div className="text-[11px] text-[#5A6478] font-medium">
                          {new Date(g.played_at).toLocaleDateString()} • {g.alley_name || 'Metro Lanes'} •{' '}
                          {g.strikes}X / {g.spares}/ / {g.opens} open
                        </div>
                      </div>

                      {g.frames && g.frames.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setExpandedGameId(expanded ? null : g.id)}
                          className="px-2.5 py-1 rounded-xl bg-[#FAF6EE] border border-[#E6DFD2] text-xs font-bold flex items-center gap-1 cursor-pointer"
                        >
                          Frames {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                        </button>
                      )}
                    </div>

                    {expanded && g.frames && (
                      <div className="pt-2">
                        <ScorecardGrid frames={g.frames} />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="alley-card p-8 text-center text-xs font-semibold text-[#5A6478] flex flex-col items-center gap-2">
            <Lock className="h-5 w-5" />
            Game history is hidden by {targetProfile.display_name}’s privacy settings.
          </div>
        ))}

      {/* TAB: FOLLOWING */}
      {activeTab === 'following' && isOwnProfile && (
        <div className="alley-card p-5 space-y-3">
          <h2 className="font-display font-bold text-base text-[#1E2433]">
            Club Bowlers ({state.profiles.length - 1})
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {state.profiles
              .filter((p) => p.id !== currentUser?.id)
              .map((p) => {
                const isF = followingSet.has(p.id);
                return (
                  <div
                    key={p.id}
                    className="p-3 rounded-2xl bg-[#FAF6EE] border-2 border-[#E6DFD2] flex items-center justify-between gap-2"
                  >
                    <BowlerLink
                      profile={p}
                      playerId={p.id}
                      subtitle={p.home_alley || 'Metro Lanes'}
                    />
                    <button
                      type="button"
                      onClick={() => toggleFollow(p.id)}
                      className={`px-3 py-1 rounded-xl text-xs font-bold border cursor-pointer ${
                        isF
                          ? 'bg-teal-50 border-teal-300 text-teal-800'
                          : 'bg-white border-[#E6DFD2] text-[#5A6478]'
                      }`}
                    >
                      {isF ? 'Following' : 'Follow'}
                    </button>
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {/* TAB: PRIVACY & SETTINGS */}
      {activeTab === 'settings' && isOwnProfile && (
        <div className="space-y-4">
          {/* Privacy Toggles */}
          <div className="alley-card p-5 space-y-3">
            <h2 className="font-display font-bold text-base text-[#1E2433] flex items-center gap-2">
              <Eye className="h-4 w-4 text-teal-600" />
              Public Profile Privacy
            </h2>
            <p className="text-xs text-[#5A6478]">
              Choose which sections other club bowlers can see when they tap your profile.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {(
                [
                  { key: 'official_stats', label: 'Official Avg, Handicap & Highs' },
                  { key: 'practice_stats', label: 'Practice Average & Casual Stats' },
                  { key: 'game_history', label: 'Game-by-Game Score History' },
                  { key: 'achievements', label: 'Achievements & Showcase Badges' },
                  { key: 'leagues', label: 'Leagues & Tournaments Joined' },
                ] as { key: keyof PrivacySettings; label: string }[]
              ).map((item) => {
                const enabled = privacy[item.key];
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() =>
                      updatePrivacySettings({ ...privacy, [item.key]: !enabled })
                    }
                    className={`p-3 rounded-2xl border-2 flex items-center justify-between text-left text-xs font-bold cursor-pointer ${
                      enabled
                        ? 'bg-teal-50 border-teal-300 text-teal-900'
                        : 'bg-[#FAF6EE] border-[#E6DFD2] text-[#5A6478]'
                    }`}
                  >
                    <span>{item.label}</span>
                    <span className="px-2 py-0.5 rounded-full bg-white text-[10px]">
                      {enabled ? 'Public' : 'Private'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Profile Info Form */}
          <form onSubmit={handleSaveProfile} className="alley-card p-5 space-y-4">
            <h2 className="font-display font-bold text-base text-[#1E2433]">
              Bowler Locker Details
            </h2>
            {savedNotice && (
              <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-700">
                Profile updated! ✓
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-[#5A6478] mb-1">Display Name</label>
                <input
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-2xl bg-[#FAF6EE] border-2 border-[#E6DFD2] text-sm font-semibold"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#5A6478] mb-1">Nickname</label>
                <input
                  type="text"
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-2xl bg-[#FAF6EE] border-2 border-[#E6DFD2] text-sm font-semibold"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#5A6478] mb-1">Handedness</label>
                <select
                  value={handedness}
                  onChange={(e) => setHandedness(e.target.value as Handedness)}
                  className="w-full px-3.5 py-2 rounded-2xl bg-[#FAF6EE] border-2 border-[#E6DFD2] text-sm font-semibold"
                >
                  <option value="right">Right-handed</option>
                  <option value="left">Left-handed</option>
                  <option value="two_handed">Two-handed</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-[#5A6478] mb-1">Favorite Ball</label>
                <input
                  type="text"
                  value={favoriteBall}
                  onChange={(e) => setFavoriteBall(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-2xl bg-[#FAF6EE] border-2 border-[#E6DFD2] text-sm font-semibold"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#5A6478] mb-1">Home Alley</label>
                <input
                  type="text"
                  value={homeAlley}
                  onChange={(e) => setHomeAlley(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-2xl bg-[#FAF6EE] border-2 border-[#E6DFD2] text-sm font-semibold"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-bold text-[#5A6478] mb-1">Bio</label>
              <textarea
                rows={2}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                className="w-full px-3.5 py-2 rounded-2xl bg-[#FAF6EE] border-2 border-[#E6DFD2] text-sm"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <div className="flex flex-wrap gap-2">
                {installPrompt && (
                  <button
                    type="button"
                    onClick={() => installPrompt.prompt()}
                    className="px-3.5 py-2 rounded-2xl bg-[#FAF6EE] border-2 border-[#E6DFD2] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" /> Install App
                  </button>
                )}
                {isDemoMode ? (
                  <button
                    type="button"
                    onClick={resetDemoData}
                    className="px-3.5 py-2 rounded-2xl bg-white border-2 border-rose-200 text-rose-600 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> Reset Demo Data
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={signOut}
                    className="px-3.5 py-2 rounded-2xl bg-white border-2 border-rose-200 text-rose-600 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <LogOut className="h-3.5 w-3.5" /> Sign Out
                  </button>
                )}
              </div>

              <button
                type="submit"
                className="px-5 py-2 rounded-2xl alley-btn-primary text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="h-3.5 w-3.5" /> Save Changes
              </button>
            </div>
          </form>
        </div>
      )}

      <InviteMatchModal
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        defaultMode={inviteMode}
        defaultOpponentId={isOwnProfile ? '' : targetProfile.id}
      />
    </div>
  );
};
