import type { AchievementDefinition, AppState, UnlockedAchievement } from '@/types/database';
import { analyzeFrames, computePlayerStats, computeStandings, isOfficialGame } from './bowling';

export const ACHIEVEMENTS_CATALOG: AchievementDefinition[] = [
  {
    id: 'first_roll',
    title: 'First Roll',
    description: 'Log your very first bowling game.',
    emoji: '🎳',
    tier: 'bronze',
    category: 'milestones',
  },
  {
    id: 'spare_hunter',
    title: 'Spare Hunter',
    description: 'Pick up 15 spares across your games.',
    emoji: '🎯',
    tier: 'bronze',
    category: 'milestones',
  },
  {
    id: 'strike_machine',
    title: 'Strike Machine',
    description: 'Throw 25 total strikes.',
    emoji: '⚡',
    tier: 'silver',
    category: 'milestones',
  },
  {
    id: 'turkey_trot',
    title: 'Turkey Trot',
    description: 'Roll 3 strikes in a row (Turkey) in one game.',
    emoji: '🦃',
    tier: 'silver',
    category: 'streaks',
  },
  {
    id: 'hambone_hero',
    title: 'Hambone Hero',
    description: 'Roll 4 strikes in a row (Hambone) in one game.',
    emoji: '🍖',
    tier: 'gold',
    category: 'streaks',
  },
  {
    id: 'five_bagger',
    title: 'Five-Bagger',
    description: 'String together 5 consecutive strikes!',
    emoji: '🖐️',
    tier: 'gold',
    category: 'streaks',
  },
  {
    id: 'split_converter',
    title: 'Split Sniper',
    description: 'Convert at least 2 splits in tracked games.',
    emoji: '✂️',
    tier: 'silver',
    category: 'streaks',
  },
  {
    id: 'clean_slate',
    title: 'Clean Slate',
    description: 'Bowl a complete 10-frame game with zero open frames.',
    emoji: '✨',
    tier: 'gold',
    category: 'scoring',
  },
  {
    id: 'club_175',
    title: '175+ Roller',
    description: 'Break 175 scratch in any game.',
    emoji: '⭐',
    tier: 'bronze',
    category: 'scoring',
  },
  {
    id: 'club_200',
    title: '200 Club',
    description: 'Crack the 200+ scratch milestone.',
    emoji: '🔥',
    tier: 'silver',
    category: 'scoring',
  },
  {
    id: 'club_250',
    title: '250 Rocket',
    description: 'Bowl a scorching 250+ scratch game.',
    emoji: '🚀',
    tier: 'gold',
    category: 'scoring',
  },
  {
    id: 'perfect_300',
    title: 'Perfect 300',
    description: '12 strikes, zero mercy. Bowling immortality.',
    emoji: '👑',
    tier: 'legend',
    category: 'scoring',
  },
  {
    id: 'series_600',
    title: '600 Series',
    description: 'Post a 600+ scratch 3-game series.',
    emoji: '💎',
    tier: 'gold',
    category: 'scoring',
  },
  {
    id: 'league_regular',
    title: 'League Regular',
    description: 'Join your first High-Rollers league or tournament.',
    emoji: '🏅',
    tier: 'bronze',
    category: 'competitive',
  },
  {
    id: 'multi_leaguer',
    title: 'Alley Ironman',
    description: 'Compete across 2 or more leagues/tournaments.',
    emoji: '🛡️',
    tier: 'silver',
    category: 'competitive',
  },
  {
    id: 'rivalry_winner',
    title: 'Rivalry Winner',
    description: 'Win an official head-to-head competitive challenge.',
    emoji: '⚔️',
    tier: 'silver',
    category: 'competitive',
  },
  {
    id: 'social_butterfly',
    title: 'Alley Socialite',
    description: 'Share a post, comment, or +1 open bowling plan.',
    emoji: '📣',
    tier: 'bronze',
    category: 'social',
  },
  {
    id: 'champion',
    title: 'Club Champion',
    description: 'Finish #1 in a completed league or tournament.',
    emoji: '🏆',
    tier: 'legend',
    category: 'competitive',
  },
];

export function evaluatePlayerAchievements(
  playerId: string,
  state: AppState,
): UnlockedAchievement[] {
  const myGames = state.games.filter(
    (g) => g.player_id === playerId && g.verification_status !== 'disputed',
  );
  const stats = computePlayerStats(playerId, state.games);

  const totalSpares = myGames.reduce((s, g) => s + g.spares, 0);
  const totalStrikes = myGames.reduce((s, g) => s + g.strikes, 0);
  const totalSplits = myGames.reduce((s, g) => s + (g.splits_converted ?? 0), 0);

  let bestStreak = 0;
  let hasCleanGame = false;
  let maxScratchAny = 0;

  for (const g of myGames) {
    if (g.scratch_score > maxScratchAny) maxScratchAny = g.scratch_score;
    const analysis = g.frames && g.frames.length > 0 ? analyzeFrames(g.frames) : null;
    const streak = Math.max(g.max_strike_streak ?? 0, analysis?.maxStrikeStreak ?? 0);
    if (streak > bestStreak) bestStreak = streak;
    if (g.is_clean_game || analysis?.isCleanGame) hasCleanGame = true;
  }

  // Also check 3-game series across ALL non-disputed games
  const bySession = new Map<string, number[]>();
  for (const g of myGames) {
    const key = g.match_id || g.challenge_id || g.played_at.slice(0, 10);
    const arr = bySession.get(key) ?? [];
    arr.push(g.scratch_score);
    bySession.set(key, arr);
  }
  let bestSeriesAll = stats.highSeries;
  for (const scores of bySession.values()) {
    const top3 = [...scores].sort((a, b) => b - a).slice(0, 3);
    const sum = top3.reduce((a, b) => a + b, 0);
    if (sum > bestSeriesAll) bestSeriesAll = sum;
  }

  const enteredSeasons = new Set(
    state.seasonEntries.filter((e) => e.player_id === playerId).map((e) => e.season_id),
  );

  const challengeWins = state.challenges.filter(
    (c) =>
      c.status === 'completed' &&
      c.winner_id === playerId &&
      (c.challenge_mode ?? 'competitive') === 'competitive',
  ).length;

  const socialActivityCount =
    state.feedPosts.filter((p) => p.author_id === playerId).length +
    state.feedComments.filter((c) => c.author_id === playerId).length +
    state.feedPlanRsvps.filter((r) => r.player_id === playerId).length;

  const isChampion = state.seasons
    .filter((s) => s.status === 'completed')
    .some((s) => {
      const standings = computeStandings(s, state.teams, state.seasonEntries, state.matches, state.games);
      return standings[0]?.memberIds.includes(playerId);
    });

  // Also ensure official game count contributes cleanly
  const officialCount = myGames.filter(isOfficialGame).length;
  void officialCount;

  const pct = (current: number, target: number) =>
    Math.min(100, Math.round((current / Math.max(1, target)) * 100));

  return ACHIEVEMENTS_CATALOG.map((def) => {
    let unlocked = false;
    let progress = 0;
    let progressLabel = '';

    switch (def.id) {
      case 'first_roll':
        unlocked = myGames.length >= 1;
        progress = pct(myGames.length, 1);
        progressLabel = `${Math.min(myGames.length, 1)} / 1 game`;
        break;
      case 'spare_hunter':
        unlocked = totalSpares >= 15;
        progress = pct(totalSpares, 15);
        progressLabel = `${Math.min(totalSpares, 15)} / 15 spares`;
        break;
      case 'strike_machine':
        unlocked = totalStrikes >= 25;
        progress = pct(totalStrikes, 25);
        progressLabel = `${Math.min(totalStrikes, 25)} / 25 strikes`;
        break;
      case 'turkey_trot':
        unlocked = bestStreak >= 3;
        progress = pct(bestStreak, 3);
        progressLabel = `${Math.min(bestStreak, 3)} / 3 streak`;
        break;
      case 'hambone_hero':
        unlocked = bestStreak >= 4;
        progress = pct(bestStreak, 4);
        progressLabel = `${Math.min(bestStreak, 4)} / 4 streak`;
        break;
      case 'five_bagger':
        unlocked = bestStreak >= 5;
        progress = pct(bestStreak, 5);
        progressLabel = `${Math.min(bestStreak, 5)} / 5 streak`;
        break;
      case 'split_converter':
        unlocked = totalSplits >= 2;
        progress = pct(totalSplits, 2);
        progressLabel = `${Math.min(totalSplits, 2)} / 2 splits`;
        break;
      case 'clean_slate':
        unlocked = hasCleanGame;
        progress = unlocked ? 100 : 0;
        progressLabel = unlocked ? 'Achieved!' : '0 / 1 clean game';
        break;
      case 'club_175':
        unlocked = maxScratchAny >= 175;
        progress = pct(maxScratchAny, 175);
        progressLabel = `${Math.min(maxScratchAny, 175)} / 175`;
        break;
      case 'club_200':
        unlocked = maxScratchAny >= 200;
        progress = pct(maxScratchAny, 200);
        progressLabel = `${Math.min(maxScratchAny, 200)} / 200`;
        break;
      case 'club_250':
        unlocked = maxScratchAny >= 250;
        progress = pct(maxScratchAny, 250);
        progressLabel = `${Math.min(maxScratchAny, 250)} / 250`;
        break;
      case 'perfect_300':
        unlocked = maxScratchAny >= 300;
        progress = pct(maxScratchAny, 300);
        progressLabel = `${Math.min(maxScratchAny, 300)} / 300`;
        break;
      case 'series_600':
        unlocked = bestSeriesAll >= 600;
        progress = pct(bestSeriesAll, 600);
        progressLabel = `${Math.min(bestSeriesAll, 600)} / 600`;
        break;
      case 'league_regular':
        unlocked = enteredSeasons.size >= 1;
        progress = pct(enteredSeasons.size, 1);
        progressLabel = `${Math.min(enteredSeasons.size, 1)} / 1 league`;
        break;
      case 'multi_leaguer':
        unlocked = enteredSeasons.size >= 2;
        progress = pct(enteredSeasons.size, 2);
        progressLabel = `${Math.min(enteredSeasons.size, 2)} / 2 leagues`;
        break;
      case 'rivalry_winner':
        unlocked = challengeWins >= 1;
        progress = pct(challengeWins, 1);
        progressLabel = `${Math.min(challengeWins, 1)} / 1 win`;
        break;
      case 'social_butterfly':
        unlocked = socialActivityCount >= 1;
        progress = pct(socialActivityCount, 1);
        progressLabel = `${Math.min(socialActivityCount, 1)} / 1 share`;
        break;
      case 'champion':
        unlocked = isChampion;
        progress = isChampion ? 100 : 0;
        progressLabel = isChampion ? 'Champion!' : '0 / 1 title';
        break;
    }

    return {
      ...def,
      unlocked,
      progress,
      progressLabel,
    };
  });
}
