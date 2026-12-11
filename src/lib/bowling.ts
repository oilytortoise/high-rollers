import type {
  BonusAward,
  BonusRule,
  Challenge,
  CompetitionAward,
  FrameInput,
  Game,
  HeadToHeadSummary,
  Match,
  MatchupWarning,
  PlayerSeasonStatus,
  PlayerStats,
  PointsConfig,
  Profile,
  Season,
  SeasonEntry,
  ShootoutEntry,
  Team,
  TeamStanding,
} from '@/types/database';

export const HANDICAP_MIN_MATCHES = 3;
export const HANDICAP_WINDOW_MATCHES = 5;
export const HANDICAP_BEST_COUNT = 3;
export const COMPETITIVE_MATCH_GAMES = 3;
export const HANDICAP_RESET_DAYS = 90;
export const HANDICAP_NUDGE_WINDOW_DAYS = 15;

export const DEFAULT_POINTS_CONFIG: PointsConfig = {
  win: 2,
  tie: 1,
  loss: 0,
  per_game_win: 1,
  per_game_tie: 0.5,
  series_bonus: 2,
};

export const DEFAULT_BONUS_RULES: BonusRule[] = [
  {
    id: 'br-split',
    label: 'Split Converted',
    trigger: 'split_converted',
    points: 0.5,
    enabled: true,
    description: 'Awarded per split picked up in a match game.',
  },
  {
    id: 'br-turkey',
    label: 'Turkey (3-Bagger)',
    trigger: 'turkey',
    points: 1,
    enabled: true,
    description: '3 consecutive strikes in a single game.',
  },
  {
    id: 'br-hambone',
    label: 'Hambone (4-Bagger)',
    trigger: 'hambone',
    points: 2,
    enabled: true,
    description: '4 consecutive strikes in a single game.',
  },
  {
    id: 'br-five',
    label: '5-Bagger',
    trigger: 'five_bagger',
    points: 3,
    enabled: false,
    description: '5+ consecutive strikes in a single game.',
  },
  {
    id: 'br-clean',
    label: 'Clean Game',
    trigger: 'clean_game',
    points: 1,
    enabled: true,
    description: 'Complete 10-frame game with zero open frames.',
  },
  {
    id: 'br-200',
    label: '200+ Scratch Game',
    trigger: 'game_200',
    points: 1,
    enabled: false,
    description: 'Any scratch game of 200 or higher.',
  },
  {
    id: 'br-300',
    label: 'Perfect 300 Game',
    trigger: 'perfect_300',
    points: 5,
    enabled: true,
    description: 'Sanctioned 300 perfection!',
  },
];

export interface ScoreCalculationResult {
  frameTotals: (number | null)[];
  totalScore: number;
  strikes: number;
  spares: number;
  opens: number;
  isComplete: boolean;
}

export interface FrameAnalysisResult extends ScoreCalculationResult {
  maxStrikeStreak: number;
  isCleanGame: boolean;
  hasTurkey: boolean;
  hasHambone: boolean;
  hasFiveBagger: boolean;
  isPerfectGame: boolean;
}

function parseRollValue(symbol: string, previousPins = 0): number {
  const s = symbol.trim().toUpperCase();
  if (s === 'X') return 10;
  if (s === '/') return Math.max(0, 10 - previousPins);
  if (s === '-' || s === '' || s === 'G' || s === 'F') return 0;
  const parsed = Number.parseInt(s, 10);
  if (Number.isNaN(parsed)) return 0;
  return Math.max(0, Math.min(10, parsed));
}

function normalizeFrameRolls(frame: FrameInput): number[] {
  const isTenth = frame.frameNumber === 10;
  const rolls = frame.rolls.map((r) => r.trim().toUpperCase()).filter((r) => r.length > 0);
  if (!isTenth) {
    if (rolls[0] === 'X') return [10];
    const r1 = rolls[0] !== undefined ? parseRollValue(rolls[0], 0) : undefined;
    const r2 = rolls[1] !== undefined && r1 !== undefined ? parseRollValue(rolls[1], r1) : undefined;
    if (r1 !== undefined && r2 !== undefined) return [r1, r2];
    if (r1 !== undefined) return [r1];
    return [];
  }

  const out: number[] = [];
  for (let i = 0; i < Math.min(3, rolls.length); i++) {
    const sym = rolls[i];
    if (sym === 'X') {
      out.push(10);
    } else if (sym === '/') {
      const prev = i > 0 ? out[i - 1] : 0;
      out.push(Math.max(0, 10 - prev));
    } else {
      out.push(parseRollValue(sym, 0));
    }
  }
  return out;
}

/**
 * Standard 10-pin bowling frame scoring engine.
 * Calculates cumulative totals per frame, total score, strikes, spares, and opens.
 */
export function calculateFramesScore(frames: FrameInput[]): ScoreCalculationResult {
  const ordered = Array.from({ length: 10 }, (_, idx) => {
    const found = frames.find((f) => f.frameNumber === idx + 1);
    return found ?? { frameNumber: idx + 1, rolls: [] };
  });

  const frameRolls = ordered.map(normalizeFrameRolls);
  const flatRolls: number[] = [];
  const frameStartIndex: number[] = [];

  for (let i = 0; i < 10; i++) {
    frameStartIndex[i] = flatRolls.length;
    flatRolls.push(...frameRolls[i]);
  }

  const frameTotals: (number | null)[] = Array(10).fill(null);
  let runningTotal = 0;
  let strikes = 0;
  let spares = 0;
  let opens = 0;

  for (let i = 0; i < 10; i++) {
    const rolls = frameRolls[i];
    const start = frameStartIndex[i];

    if (i < 9) {
      if (rolls.length === 0) continue;
      if (rolls[0] === 10) {
        strikes += 1;
        if (flatRolls[start + 1] !== undefined && flatRolls[start + 2] !== undefined) {
          runningTotal += 10 + flatRolls[start + 1] + flatRolls[start + 2];
          frameTotals[i] = runningTotal;
        }
      } else if (rolls.length >= 2) {
        const frameSum = rolls[0] + rolls[1];
        if (frameSum === 10) {
          spares += 1;
          if (flatRolls[start + 2] !== undefined) {
            runningTotal += 10 + flatRolls[start + 2];
            frameTotals[i] = runningTotal;
          }
        } else {
          opens += 1;
          runningTotal += frameSum;
          frameTotals[i] = runningTotal;
        }
      }
    } else {
      if (rolls.length === 0) continue;
      if (rolls[0] === 10) strikes += 1;
      if (rolls[1] === 10 && rolls[0] === 10) strikes += 1;
      if (rolls[2] === 10 && (rolls[1] === 10 || rolls[0] + (rolls[1] ?? 0) === 10)) strikes += 1;

      if (rolls.length >= 2 && rolls[0] < 10 && rolls[0] + rolls[1] === 10) {
        spares += 1;
      } else if (rolls.length >= 3 && rolls[0] === 10 && rolls[1] < 10 && rolls[1] + rolls[2] === 10) {
        spares += 1;
      }

      const needsThird = rolls[0] === 10 || (rolls.length >= 2 && rolls[0] + rolls[1] === 10);
      const completeTenth = needsThird ? rolls.length === 3 : rolls.length === 2;

      if (completeTenth) {
        if (rolls[0] < 10 && rolls[0] + rolls[1] < 10) {
          opens += 1;
        } else if (rolls[0] === 10 && rolls[1] < 10 && rolls[1] + (rolls[2] ?? 0) < 10) {
          opens += 1;
        }
        const sum10 = rolls.reduce((a, b) => a + b, 0);
        runningTotal += sum10;
        frameTotals[9] = runningTotal;
      }
    }
  }

  const lastCompleted = [...frameTotals].reverse().find((v) => v !== null) ?? runningTotal;
  const isComplete = frameTotals[9] !== null;

  return {
    frameTotals,
    totalScore: lastCompleted,
    strikes,
    spares,
    opens,
    isComplete,
  };
}

/**
 * Extended frame analyzer computing consecutive strike streaks (Turkey, Hambone, 5-Bagger),
 * Clean Game status, and Perfect 300 detection.
 */
export function analyzeFrames(frames: FrameInput[]): FrameAnalysisResult {
  const base = calculateFramesScore(frames);
  const ordered = Array.from({ length: 10 }, (_, idx) => {
    const found = frames.find((f) => f.frameNumber === idx + 1);
    return found ?? { frameNumber: idx + 1, rolls: [] };
  });

  // Build ordered roll outcomes where a strike roll is marked true
  const strikeSequence: boolean[] = [];
  for (let i = 0; i < 10; i++) {
    const rolls = normalizeFrameRolls(ordered[i]);
    if (i < 9) {
      if (rolls.length === 0) continue;
      if (rolls[0] === 10) {
        strikeSequence.push(true);
      } else {
        strikeSequence.push(false);
        if (rolls.length > 1) strikeSequence.push(false);
      }
    } else {
      for (let rIdx = 0; rIdx < rolls.length; rIdx++) {
        const val = rolls[rIdx];
        if (rIdx === 0) {
          strikeSequence.push(val === 10);
        } else if (rIdx === 1) {
          strikeSequence.push(rolls[0] === 10 && val === 10);
        } else {
          const prevClean = rolls[1] === 10 || rolls[0] + rolls[1] === 10;
          strikeSequence.push(prevClean && val === 10);
        }
      }
    }
  }

  let currentStreak = 0;
  let maxStrikeStreak = 0;
  for (const isStrike of strikeSequence) {
    if (isStrike) {
      currentStreak += 1;
      if (currentStreak > maxStrikeStreak) maxStrikeStreak = currentStreak;
    } else {
      currentStreak = 0;
    }
  }

  const isCleanGame = base.isComplete && base.opens === 0;
  const hasTurkey = maxStrikeStreak >= 3;
  const hasHambone = maxStrikeStreak >= 4;
  const hasFiveBagger = maxStrikeStreak >= 5;
  const isPerfectGame = base.totalScore === 300 && base.isComplete;

  return {
    ...base,
    maxStrikeStreak,
    isCleanGame,
    hasTurkey,
    hasHambone,
    hasFiveBagger,
    isPerfectGame,
  };
}

/**
 * Determines whether a game counts toward Official Statistics & Handicap.
 * Practice games NEVER count toward official stats or handicap.
 */
export function isOfficialGame(game: Game): boolean {
  if (game.game_type === 'practice') return false;
  if (game.verification_status === 'disputed') return false;
  if (game.game_type === 'tournament') return true;
  if (game.game_type === 'challenge') {
    return Boolean(game.is_official) && game.verification_status !== 'pending';
  }
  return false;
}

/**
 * Computes handicap pins per game based on season configuration.
 * Returns 0 in scratch mode or when no established average (> 0) exists.
 * Never returns negative handicap when a bowler's average exceeds handicap_basis.
 */
export function calculateHandicap(
  average: number,
  season: Pick<Season, 'scoring_mode' | 'handicap_basis' | 'handicap_percent'>,
): number {
  if (season.scoring_mode === 'scratch' || average <= 0) return 0;
  const diff = season.handicap_basis - average;
  if (diff <= 0) return 0;
  return Math.floor((diff * season.handicap_percent) / 100);
}

interface RatedSession {
  key: string;
  playedAtMs: number;
  playedAtIso: string;
  scores: number[];
}

const DAY_MS = 86400000;

/**
 * Computes personal career/recent bowling performance statistics for a player.
 * Strictly separates Official games (League + Tournament + Verified Competitive Matches)
 * from Practice games, enforces a 3-match delay before handicap activates, and resets
 * handicaps after 90 days (3 months) of no rated competitive matches.
 */
export function computePlayerStats(
  playerId: string,
  games: Game[],
  activeSeason?: Season | null,
  challenges: Challenge[] = [],
  nowMs: number = Date.now(),
): PlayerStats {
  const playerGames = [...games]
    .filter((g) => g.player_id === playerId && g.verification_status !== 'disputed')
    .sort((a, b) => new Date(b.played_at).getTime() - new Date(a.played_at).getTime());

  const avgNum = (nums: number[]) =>
    nums.length ? Math.round((nums.reduce((s, n) => s + n, 0) / nums.length) * 10) / 10 : 0;
  const avg = (list: Game[]) => avgNum(list.map((g) => g.scratch_score));

  const officialGames = playerGames.filter(isOfficialGame);
  const tournamentGames = playerGames.filter((g) => g.game_type === 'tournament');
  const practiceGames = playerGames.filter((g) => g.game_type === 'practice');

  // Collect rated competitive match sessions from official games
  const sessionMap = new Map<string, RatedSession>();
  for (const g of officialGames) {
    const key = g.match_id
      ? `match:${g.match_id}`
      : g.challenge_id
        ? `chal:${g.challenge_id}`
        : `tourn:${g.season_id ?? 'open'}:${g.played_at.slice(0, 10)}`;
    const playedAtMs = new Date(g.played_at).getTime();
    const existing = sessionMap.get(key);
    if (existing) {
      existing.scores.push(g.scratch_score);
      if (playedAtMs > existing.playedAtMs) {
        existing.playedAtMs = playedAtMs;
        existing.playedAtIso = g.played_at;
      }
    } else {
      sessionMap.set(key, {
        key,
        playedAtMs,
        playedAtIso: g.played_at,
        scores: [g.scratch_score],
      });
    }
  }

  // Also include completed confirmed competitive challenges without linked Game rows
  for (const c of challenges) {
    if (c.status !== 'completed') continue;
    if ((c.challenge_mode ?? 'competitive') !== 'competitive') continue;
    if (c.score_status === 'disputed') continue;
    if (c.challenger_id !== playerId && c.opponent_id !== playerId) continue;

    const key = `chal:${c.id}`;
    if (sessionMap.has(key)) continue;

    const myTotal = c.challenger_id === playerId ? c.challenger_score : c.opponent_score;
    if (myTotal === null || myTotal === undefined) continue;

    const gamesCount = Math.max(1, c.games_count || 1);
    const perGame = Math.round(myTotal / gamesCount);
    const scores = Array.from({ length: gamesCount }, () => perGame);
    const playedAtIso = c.proposed_at || c.created_at;
    sessionMap.set(key, {
      key,
      playedAtMs: new Date(playedAtIso).getTime(),
      playedAtIso,
      scores,
    });
  }

  const sortedSessions = Array.from(sessionMap.values()).sort(
    (a, b) => a.playedAtMs - b.playedAtMs,
  );

  // Build active cycle by breaking whenever gap between consecutive rated matches > 90 days
  let activeCycle: RatedSession[] = [];
  for (const session of sortedSessions) {
    if (activeCycle.length === 0) {
      activeCycle = [session];
    } else {
      const prev = activeCycle[activeCycle.length - 1];
      const gapDays = (session.playedAtMs - prev.playedAtMs) / DAY_MS;
      if (gapDays > HANDICAP_RESET_DAYS) {
        activeCycle = [session];
      } else {
        activeCycle.push(session);
      }
    }
  }

  const lastSession =
    sortedSessions.length > 0 ? sortedSessions[sortedSessions.length - 1] : null;
  const daysSinceLastRatedMatch = lastSession
    ? Math.max(0, Math.floor((nowMs - lastSession.playedAtMs) / DAY_MS))
    : null;

  const careerOfficialScores = [
    ...officialGames.map((g) => g.scratch_score),
    ...Array.from(sessionMap.values())
      .filter((s) => s.key.startsWith('chal:') && !officialGames.some((g) => `chal:${g.challenge_id}` === s.key))
      .flatMap((s) => s.scores),
  ];

  let handicapStatus: PlayerStats['handicapStatus'] = 'establishing';
  let ratedMatchesInCycle = 0;
  let matchesNeededForHandicap = HANDICAP_MIN_MATCHES;
  let daysUntilHandicapReset: number | null = null;
  let currentHandicap = 0;
  let handicapAverage = 0;
  let officialAverage = avgNum(careerOfficialScores);

  if (!lastSession || daysSinceLastRatedMatch === null) {
    handicapStatus = 'establishing';
    ratedMatchesInCycle = 0;
    matchesNeededForHandicap = HANDICAP_MIN_MATCHES;
    daysUntilHandicapReset = null;
    currentHandicap = 0;
    handicapAverage = 0;
  } else if (daysSinceLastRatedMatch > HANDICAP_RESET_DAYS) {
    handicapStatus = 'expired';
    ratedMatchesInCycle = 0;
    matchesNeededForHandicap = HANDICAP_MIN_MATCHES;
    daysUntilHandicapReset = 0;
    currentHandicap = 0;
    handicapAverage = 0;
  } else if (activeCycle.length < HANDICAP_MIN_MATCHES) {
    handicapStatus = 'establishing';
    ratedMatchesInCycle = activeCycle.length;
    matchesNeededForHandicap = HANDICAP_MIN_MATCHES - activeCycle.length;
    daysUntilHandicapReset = Math.max(0, HANDICAP_RESET_DAYS - daysSinceLastRatedMatch);
    officialAverage = avgNum(activeCycle.flatMap((s) => s.scores));
    handicapAverage = 0;
    currentHandicap = 0;
  } else {
    const cycleScores = activeCycle.flatMap((s) => s.scores);
    officialAverage = avgNum(cycleScores);
    const lastFive = activeCycle.slice(-HANDICAP_WINDOW_MATCHES);
    const matchAvgs = lastFive.map((s) => avgNum(s.scores));
    const bestThree = [...matchAvgs].sort((a, b) => b - a).slice(0, HANDICAP_BEST_COUNT);
    handicapAverage = avgNum(bestThree);
    ratedMatchesInCycle = activeCycle.length;
    matchesNeededForHandicap = 0;
    daysUntilHandicapReset = Math.max(0, HANDICAP_RESET_DAYS - daysSinceLastRatedMatch);
    handicapStatus =
      daysUntilHandicapReset <= HANDICAP_NUDGE_WINDOW_DAYS ? 'expiring_soon' : 'established';
    currentHandicap = activeSeason ? calculateHandicap(handicapAverage, activeSeason) : 0;
  }

  if (playerGames.length === 0) {
    return {
      totalGames: 0,
      officialGamesCount: officialGames.length,
      practiceGamesCount: 0,
      officialAverage,
      handicapAverage,
      overallAverage: officialAverage,
      tournamentAverage: 0,
      practiceAverage: 0,
      highGame: 0,
      highSeries: 0,
      strikePct: 0,
      sparePct: 0,
      recentTrendDelta: 0,
      currentHandicap,
      handicapStatus,
      ratedMatchesInCycle,
      matchesNeededForHandicap,
      lastRatedMatchAt: lastSession?.playedAtIso ?? null,
      daysSinceLastRatedMatch,
      daysUntilHandicapReset,
    };
  }

  const overallAverage = avg(playerGames);
  const statPool = officialGames.length > 0 ? officialGames : playerGames;

  const highGame = statPool.reduce((m, g) => Math.max(m, g.scratch_score), 0);

  const bySession = new Map<string, number[]>();
  for (const g of statPool) {
    const key = g.match_id || g.challenge_id || g.played_at.slice(0, 10);
    const arr = bySession.get(key) ?? [];
    arr.push(g.scratch_score);
    bySession.set(key, arr);
  }
  let highSeries = 0;
  for (const scores of bySession.values()) {
    const top3 = [...scores].sort((a, b) => b - a).slice(0, 3);
    const sum = top3.reduce((a, b) => a + b, 0);
    if (sum > highSeries) highSeries = sum;
  }

  const totalStrikes = statPool.reduce((s, g) => s + g.strikes, 0);
  const totalSpares = statPool.reduce((s, g) => s + g.spares, 0);
  const totalFrames = statPool.length * 10;
  const nonStrikeFrames = Math.max(1, totalFrames - totalStrikes);

  const strikePct = Math.round((totalStrikes / totalFrames) * 100);
  const sparePct = Math.round((totalSpares / nonStrikeFrames) * 100);

  const last5 = statPool.slice(0, 5);
  const baseAvg = officialAverage > 0 ? officialAverage : overallAverage;
  const recentTrendDelta = Math.round((avg(last5) - baseAvg) * 10) / 10;

  return {
    totalGames: playerGames.length,
    officialGamesCount: officialGames.length,
    practiceGamesCount: practiceGames.length,
    officialAverage,
    handicapAverage,
    overallAverage,
    tournamentAverage: avg(tournamentGames),
    practiceAverage: avg(practiceGames),
    highGame,
    highSeries,
    strikePct,
    sparePct,
    recentTrendDelta,
    currentHandicap,
    handicapStatus,
    ratedMatchesInCycle,
    matchesNeededForHandicap,
    lastRatedMatchAt: lastSession?.playedAtIso ?? null,
    daysSinceLastRatedMatch,
    daysUntilHandicapReset,
  };
}

/**
 * Builds the sorted standings table for a season/league.
 */
export function computeStandings(
  season: Season,
  teams: Team[],
  entries: SeasonEntry[],
  matches: Match[],
  games: Game[],
): TeamStanding[] {
  const seasonTeams = teams.filter((t) => t.season_id === season.id);
  const seasonMatches = matches.filter((m) => m.season_id === season.id && m.status === 'completed');
  const seasonGames = games.filter((g) => g.season_id === season.id && g.game_type === 'tournament');

  const raw: Omit<TeamStanding, 'rank'>[] = seasonTeams.map((team) => {
    const memberIds = entries
      .filter((e) => e.season_id === season.id && e.team_id === team.id)
      .map((e) => e.player_id);

    let played = 0;
    let wins = 0;
    let losses = 0;
    let ties = 0;
    let points = 0;
    let bonusPoints = 0;
    let totalPins = 0;

    for (const m of seasonMatches) {
      const isHome = m.home_team_id === team.id;
      const isAway = m.away_team_id === team.id;
      if (!isHome && !isAway) continue;

      played += 1;
      const myPins = isHome ? m.home_total_pins : m.away_total_pins;
      const oppPins = isHome ? m.away_total_pins : m.home_total_pins;
      const myPts = isHome ? m.home_points : m.away_points;
      const myBonus = isHome ? m.home_bonus_points ?? 0 : m.away_bonus_points ?? 0;

      totalPins += myPins;
      points += myPts;
      bonusPoints += myBonus;

      if (m.winner_team_id === team.id || (!m.winner_team_id && myPins > oppPins)) {
        wins += 1;
      } else if (myPins === oppPins) {
        ties += 1;
      } else {
        losses += 1;
      }
    }

    const teamGames = seasonGames.filter((g) => memberIds.includes(g.player_id));
    const avgBase = teamGames.length
      ? teamGames.reduce((acc, g) => acc + g.scratch_score, 0) / teamGames.length
      : 0;
    const highGame = teamGames.reduce((max, g) => Math.max(max, g.scratch_score), 0);

    return {
      team,
      memberIds,
      played,
      wins,
      losses,
      ties,
      points: Math.round(points * 100) / 100,
      bonusPoints: Math.round(bonusPoints * 100) / 100,
      totalPins,
      average: Math.round(avgBase * 10) / 10,
      highGame,
    };
  });

  raw.sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.totalPins !== a.totalPins) return b.totalPins - a.totalPins;
    return b.wins - a.wins;
  });

  return raw.map((item, idx) => ({ ...item, rank: idx + 1 }));
}

/**
 * Computes a player's full status inside a specific season/league or tournament.
 */
export function computePlayerSeasonStatus(
  playerId: string,
  season: Season,
  teams: Team[],
  entries: SeasonEntry[],
  matches: Match[],
  standings: TeamStanding[],
): PlayerSeasonStatus {
  const entry = entries.find((e) => e.season_id === season.id && e.player_id === playerId) ?? null;
  const team = entry?.team_id ? teams.find((t) => t.id === entry.team_id) ?? null : null;
  const standing = team ? standings.find((s) => s.team.id === team.id) ?? null : null;

  const progressPct = Math.min(
    100,
    Math.round((season.current_round / Math.max(1, season.total_rounds)) * 100),
  );

  const teamMatches = team
    ? matches.filter(
        (m) =>
          m.season_id === season.id &&
          (m.home_team_id === team.id || m.away_team_id === team.id),
      )
    : [];

  const overdueMatches = teamMatches.filter(
    (m) => m.round_number < season.current_round && m.status !== 'completed',
  );

  const currentRoundMatch =
    teamMatches.find((m) => m.round_number === season.current_round) ??
    teamMatches.find((m) => m.status !== 'completed') ??
    null;

  let currentRoundResult: PlayerSeasonStatus['currentRoundResult'] = null;
  if (currentRoundMatch && team) {
    if (currentRoundMatch.status !== 'completed') {
      currentRoundResult = 'pending';
    } else {
      const isHome = currentRoundMatch.home_team_id === team.id;
      const myPins = isHome ? currentRoundMatch.home_total_pins : currentRoundMatch.away_total_pins;
      const oppPins = isHome ? currentRoundMatch.away_total_pins : currentRoundMatch.home_total_pins;
      if (currentRoundMatch.winner_team_id === team.id || myPins > oppPins) {
        currentRoundResult = 'win';
      } else if (
        (currentRoundMatch.winner_team_id && currentRoundMatch.winner_team_id !== team.id) ||
        myPins < oppPins
      ) {
        currentRoundResult = 'loss';
      } else {
        currentRoundResult = 'tie';
      }
    }
  }

  return {
    season,
    entry,
    team,
    standing,
    totalTeams: standings.length,
    progressPct,
    isBehind: overdueMatches.length > 0,
    overdueMatches,
    currentRoundMatch,
    currentRoundResult,
  };
}

/**
 * Evaluates enabled bonus rules on a team's games in a match.
 */
export function evaluateMatchBonusAwards(
  teamId: string,
  teamGames: Game[],
  bonusRules: BonusRule[],
): BonusAward[] {
  const awards: BonusAward[] = [];
  const enabledRules = bonusRules.filter((r) => r.enabled && r.points > 0 && r.trigger !== 'custom');

  for (const rule of enabledRules) {
    let count = 0;
    for (const g of teamGames) {
      const frameStats = g.frames && g.frames.length > 0 ? analyzeFrames(g.frames) : null;
      const streak = g.max_strike_streak ?? frameStats?.maxStrikeStreak ?? 0;
      const clean = g.is_clean_game ?? frameStats?.isCleanGame ?? false;

      switch (rule.trigger) {
        case 'split_converted':
          count += g.splits_converted ?? 0;
          break;
        case 'turkey':
          if (streak >= 3) count += 1;
          break;
        case 'hambone':
          if (streak >= 4) count += 1;
          break;
        case 'five_bagger':
          if (streak >= 5) count += 1;
          break;
        case 'clean_game':
          if (clean) count += 1;
          break;
        case 'game_200':
          if (g.scratch_score >= 200) count += 1;
          break;
        case 'perfect_300':
          if (g.scratch_score === 300) count += 1;
          break;
      }
    }

    if (count > 0) {
      awards.push({
        team_id: teamId,
        rule_id: rule.id,
        label: rule.label,
        points: Math.round(rule.points * count * 100) / 100,
        count,
      });
    }
  }

  return awards;
}

/**
 * Recomputes a match's home/away pins, base points, bonus points, winner, and status.
 * Supports both 'match_total' and 'per_game_series' league configurations + bonus rules.
 */
export function recalculateMatchFromGames(
  match: Match,
  allGames: Game[],
  entries: SeasonEntry[],
  markCompleted: boolean,
  season?: Season | null,
  manualBonusAwards?: BonusAward[],
): Match {
  const matchGames = allGames.filter((g) => g.match_id === match.id);
  const homeMemberIds = new Set(
    entries
      .filter((e) => e.season_id === match.season_id && e.team_id === match.home_team_id)
      .map((e) => e.player_id),
  );
  const awayMemberIds = new Set(
    entries
      .filter((e) => e.season_id === match.season_id && e.team_id === match.away_team_id)
      .map((e) => e.player_id),
  );

  const homeGames = matchGames.filter((g) => homeMemberIds.has(g.player_id));
  const awayGames = matchGames.filter((g) => awayMemberIds.has(g.player_id));

  const homePins = homeGames.reduce((s, g) => s + g.total_score, 0);
  const awayPins = awayGames.reduce((s, g) => s + g.total_score, 0);

  const completed = markCompleted || match.status === 'completed';
  const pointsMode = season?.points_mode ?? 'match_total';
  const cfg = season?.points_config ?? DEFAULT_POINTS_CONFIG;
  const bonusRules = season?.bonus_rules ?? [];

  const autoHomeBonuses = evaluateMatchBonusAwards(match.home_team_id, homeGames, bonusRules);
  const autoAwayBonuses = evaluateMatchBonusAwards(match.away_team_id, awayGames, bonusRules);
  const customBonuses =
    manualBonusAwards ?? (match.bonus_awards ?? []).filter((b) => b.rule_id.startsWith('custom-'));

  const allBonuses = [...autoHomeBonuses, ...autoAwayBonuses, ...customBonuses];
  const homeBonus =
    Math.round(
      allBonuses
        .filter((b) => b.team_id === match.home_team_id)
        .reduce((s, b) => s + b.points, 0) * 100,
    ) / 100;
  const awayBonus =
    Math.round(
      allBonuses
        .filter((b) => b.team_id === match.away_team_id)
        .reduce((s, b) => s + b.points, 0) * 100,
    ) / 100;

  let homeBasePoints = 0;
  let awayBasePoints = 0;
  let winnerId: string | null = null;

  if (completed && (homePins > 0 || awayPins > 0)) {
    if (pointsMode === 'per_game_series') {
      const gameCount = season?.games_per_match ?? 3;
      for (let gNum = 1; gNum <= gameCount; gNum++) {
        const hg = homeGames.filter((g) => g.game_number === gNum);
        const ag = awayGames.filter((g) => g.game_number === gNum);
        if (hg.length === 0 && ag.length === 0) continue;
        const hSum = hg.reduce((s, g) => s + g.total_score, 0);
        const aSum = ag.reduce((s, g) => s + g.total_score, 0);
        if (hSum > aSum) homeBasePoints += cfg.per_game_win;
        else if (aSum > hSum) awayBasePoints += cfg.per_game_win;
        else {
          homeBasePoints += cfg.per_game_tie;
          awayBasePoints += cfg.per_game_tie;
        }
      }
      if (homePins > awayPins) {
        homeBasePoints += cfg.series_bonus;
        winnerId = match.home_team_id;
      } else if (awayPins > homePins) {
        awayBasePoints += cfg.series_bonus;
        winnerId = match.away_team_id;
      } else {
        homeBasePoints += cfg.series_bonus / 2;
        awayBasePoints += cfg.series_bonus / 2;
      }
    } else {
      if (homePins > awayPins) {
        homeBasePoints = cfg.win;
        awayBasePoints = cfg.loss;
        winnerId = match.home_team_id;
      } else if (awayPins > homePins) {
        awayBasePoints = cfg.win;
        homeBasePoints = cfg.loss;
        winnerId = match.away_team_id;
      } else {
        homeBasePoints = cfg.tie;
        awayBasePoints = cfg.tie;
      }
    }
  }

  let nextStatus: Match['status'] = match.status;
  if (completed) {
    nextStatus = 'completed';
  } else if (matchGames.length > 0 && (match.status === 'scheduled' || match.status === 'booked')) {
    nextStatus = 'in_progress';
  }

  return {
    ...match,
    status: nextStatus,
    home_total_pins: homePins,
    away_total_pins: awayPins,
    home_bonus_points: completed ? homeBonus : 0,
    away_bonus_points: completed ? awayBonus : 0,
    bonus_awards: allBonuses,
    home_points: completed ? Math.round((homeBasePoints + homeBonus) * 100) / 100 : 0,
    away_points: completed ? Math.round((awayBasePoints + awayBonus) * 100) / 100 : 0,
    winner_team_id: winnerId,
    completed_at: completed ? match.completed_at || new Date().toISOString() : null,
  };
}

/**
 * Generates a balanced circle-method round-robin schedule for any number of teams.
 */
export function generateRoundRobinMatches(
  seasonId: string,
  teamIds: string[],
  startDateIso: string,
  totalRounds?: number,
): Omit<Match, 'id'>[] {
  if (teamIds.length < 2) return [];

  const list: (string | null)[] = [...teamIds];
  if (list.length % 2 === 1) {
    list.push(null);
  }

  const n = list.length;
  const cycleRounds = n - 1;
  const roundsToBuild = totalRounds ?? cycleRounds;
  const startMs = new Date(startDateIso).getTime();
  const weekMs = 7 * 24 * 60 * 60 * 1000;

  const matches: Omit<Match, 'id'>[] = [];
  const rotating = [...list];

  for (let r = 0; r < roundsToBuild; r++) {
    const roundNumber = r + 1;
    const scheduledAt = new Date(startMs + r * weekMs).toISOString();

    for (let i = 0; i < n / 2; i++) {
      const t1 = rotating[i];
      const t2 = rotating[n - 1 - i];
      if (!t1 || !t2) continue;

      const swapHomeAway = r % 2 === 1 && i === 0;
      const home_team_id = swapHomeAway ? t2 : t1;
      const away_team_id = swapHomeAway ? t1 : t2;

      matches.push({
        season_id: seasonId,
        round_number: roundNumber,
        home_team_id,
        away_team_id,
        scheduled_at: scheduledAt,
        status: 'scheduled',
        home_points: 0,
        away_points: 0,
        home_total_pins: 0,
        away_total_pins: 0,
        home_bonus_points: 0,
        away_bonus_points: 0,
        bonus_awards: [],
        score_status: 'none',
        winner_team_id: null,
        completed_at: null,
      });
    }

    const last = rotating.pop()!;
    rotating.splice(1, 0, last);
  }

  return matches;
}

/**
 * Analyzes a proposed manual matchup edit by an admin and warns about potential
 * scoring imbalances, double-bookings, repeat-opponent skew, or already-scored games.
 */
export function analyzeMatchupChange(
  season: Season,
  matches: Match[],
  teams: Team[],
  matchId: string,
  newHomeTeamId: string,
  newAwayTeamId: string,
): MatchupWarning[] {
  const warnings: MatchupWarning[] = [];
  const targetMatch = matches.find((m) => m.id === matchId);
  if (!targetMatch) return warnings;

  const teamName = (id: string) => teams.find((t) => t.id === id)?.name ?? 'Team';

  if (newHomeTeamId === newAwayTeamId) {
    warnings.push({
      severity: 'error',
      code: 'same_team',
      message: 'A team/player cannot be matched against themselves.',
    });
    return warnings;
  }

  const seasonMatches = matches.filter((m) => m.season_id === season.id);
  const otherRoundMatches = seasonMatches.filter(
    (m) => m.round_number === targetMatch.round_number && m.id !== targetMatch.id,
  );

  for (const tid of [newHomeTeamId, newAwayTeamId]) {
    const conflict = otherRoundMatches.find(
      (m) => m.home_team_id === tid || m.away_team_id === tid,
    );
    if (conflict) {
      warnings.push({
        severity: 'error',
        code: 'double_booked',
        message: `${teamName(tid)} is already scheduled in Round ${targetMatch.round_number} — double-booking would give them extra points opportunities.`,
      });
    }
  }

  if (
    targetMatch.status === 'completed' ||
    targetMatch.home_total_pins > 0 ||
    targetMatch.away_total_pins > 0
  ) {
    warnings.push({
      severity: 'warning',
      code: 'already_scored',
      message: 'This match already has recorded pins or points. Changing teams may invalidate standings.',
    });
  }

  const oldIds = [targetMatch.home_team_id, targetMatch.away_team_id];
  for (const oldId of oldIds) {
    if (oldId !== newHomeTeamId && oldId !== newAwayTeamId) {
      const stillInRound = otherRoundMatches.some(
        (m) => m.home_team_id === oldId || m.away_team_id === oldId,
      );
      if (!stillInRound) {
        warnings.push({
          severity: 'warning',
          code: 'displaced_team_bye',
          message: `${teamName(oldId)} will be left without a match in Round ${targetMatch.round_number}, resulting in fewer total points opportunities.`,
        });
      }
    }
  }

  // Simulate updated matches to check repeat-opponent skew & total match count spread
  const simulated = seasonMatches.map((m) =>
    m.id === matchId ? { ...m, home_team_id: newHomeTeamId, away_team_id: newAwayTeamId } : m,
  );

  const pairCounts = new Map<string, number>();
  const matchCounts = new Map<string, number>();
  for (const t of teams.filter((tm) => tm.season_id === season.id)) {
    matchCounts.set(t.id, 0);
  }

  for (const m of simulated) {
    const key = [m.home_team_id, m.away_team_id].sort().join('::');
    pairCounts.set(key, (pairCounts.get(key) ?? 0) + 1);
    matchCounts.set(m.home_team_id, (matchCounts.get(m.home_team_id) ?? 0) + 1);
    matchCounts.set(m.away_team_id, (matchCounts.get(m.away_team_id) ?? 0) + 1);
  }

  const newPairKey = [newHomeTeamId, newAwayTeamId].sort().join('::');
  const newPairCount = pairCounts.get(newPairKey) ?? 0;
  const maxOtherPair = Math.max(0, ...Array.from(pairCounts.values()));
  if (newPairCount >= 2 && newPairCount >= maxOtherPair) {
    warnings.push({
      severity: 'warning',
      code: 'repeat_opponent_skew',
      message: `${teamName(newHomeTeamId)} vs ${teamName(newAwayTeamId)} would now meet ${newPairCount} times this league, which may skew head-to-head standings.`,
    });
  }

  const counts = Array.from(matchCounts.values());
  if (counts.length >= 2 && Math.max(...counts) - Math.min(...counts) >= 2) {
    warnings.push({
      severity: 'warning',
      code: 'uneven_matches',
      message: `Total scheduled matches across teams would become uneven (${Math.min(...counts)} to ${Math.max(...counts)} matches).`,
    });
  }

  return warnings;
}

function getBracketRoundLabel(teamsInRound: number): string {
  if (teamsInRound <= 2) return 'Final';
  if (teamsInRound <= 4) return 'Semifinals';
  if (teamsInRound <= 8) return 'Quarterfinals';
  return `Round of ${teamsInRound}`;
}

/**
 * Generates a single-elimination knockout bracket with pre-assigned IDs and next_match_id links.
 * Handles non-power-of-2 team counts via first-round byes (advancing top seeds automatically).
 */
export function generateKnockoutBracket(
  seasonId: string,
  teamIds: string[],
  startDateIso: string,
  idFactory: (prefix: string) => string = (p) => `${p}-${Math.random().toString(36).slice(2, 9)}`,
): Match[] {
  if (teamIds.length < 2) return [];

  let bracketSize = 2;
  while (bracketSize < teamIds.length) bracketSize *= 2;
  const totalRounds = Math.log2(bracketSize);
  const startMs = new Date(startDateIso).getTime();
  const weekMs = 7 * 24 * 60 * 60 * 1000;

  // Seed order (1 vs N, 2 vs N-1, etc.)
  const slots: (string | null)[] = Array(bracketSize).fill(null);
  for (let i = 0; i < teamIds.length; i++) {
    slots[i] = teamIds[i];
  }

  // Build empty match shells from final backwards or round 1 forwards
  const roundMatchIds: string[][] = [];
  for (let r = 1; r <= totalRounds; r++) {
    const count = bracketSize / Math.pow(2, r);
    const ids: string[] = [];
    for (let s = 0; s < count; s++) {
      ids.push(idFactory('km'));
    }
    roundMatchIds.push(ids);
  }

  const allMatches: Match[] = [];

  for (let rIdx = 0; rIdx < totalRounds; rIdx++) {
    const roundNumber = rIdx + 1;
    const teamsInRound = bracketSize / Math.pow(2, rIdx);
    const roundLabel = getBracketRoundLabel(teamsInRound);
    const scheduledAt = new Date(startMs + rIdx * weekMs).toISOString();
    const ids = roundMatchIds[rIdx];
    const nextIds = roundMatchIds[rIdx + 1] ?? null;

    for (let slot = 0; slot < ids.length; slot++) {
      const nextMatchId = nextIds ? nextIds[Math.floor(slot / 2)] : null;
      let homeId = 'TBD';
      let awayId = 'TBD';
      let status: Match['status'] = 'scheduled';
      let winnerId: string | null = null;

      if (rIdx === 0) {
        const s1 = slots[slot];
        const s2 = slots[bracketSize - 1 - slot];
        homeId = s1 ?? 'BYE';
        awayId = s2 ?? 'BYE';

        if (homeId !== 'BYE' && awayId === 'BYE') {
          status = 'completed';
          winnerId = homeId;
        } else if (awayId !== 'BYE' && homeId === 'BYE') {
          status = 'completed';
          winnerId = awayId;
        }
      }

      if (homeId === 'TBD' || awayId === 'TBD') {
        // Placeholder until previous round advances
      }

      allMatches.push({
        id: ids[slot],
        season_id: seasonId,
        round_number: roundNumber,
        home_team_id: homeId,
        away_team_id: awayId,
        scheduled_at: scheduledAt,
        status,
        home_points: winnerId ? 2 : 0,
        away_points: 0,
        home_total_pins: 0,
        away_total_pins: 0,
        home_bonus_points: 0,
        away_bonus_points: 0,
        bonus_awards: [],
        score_status: 'none',
        winner_team_id: winnerId,
        bracket_round: roundLabel,
        bracket_slot: slot + 1,
        next_match_id: nextMatchId,
        completed_at: winnerId ? new Date().toISOString() : null,
      });
    }
  }

  // Propagate Round 1 BYE winners into Round 2
  const r1Completed = allMatches.filter((m) => m.round_number === 1 && m.winner_team_id);
  let propagated = allMatches;
  for (const m of r1Completed) {
    propagated = advanceKnockoutWinner(propagated, m);
  }

  // Remove pure Round 1 BYE shells only if we keep bracket visual clear — keeping completed BYE shells makes bracket tree render cleanly
  return propagated;
}

/**
 * Advances the winner of a knockout match into its linked `next_match_id` slot.
 */
export function advanceKnockoutWinner(matches: Match[], completedMatch: Match): Match[] {
  if (!completedMatch.next_match_id || !completedMatch.winner_team_id) return matches;
  const slotNum = completedMatch.bracket_slot ?? 1;
  const goesToHome = slotNum % 2 === 1;

  return matches.map((m) => {
    if (m.id !== completedMatch.next_match_id) return m;
    return {
      ...m,
      home_team_id: goesToHome ? completedMatch.winner_team_id! : m.home_team_id,
      away_team_id: !goesToHome ? completedMatch.winner_team_id! : m.away_team_id,
    };
  });
}

/**
 * Computes leaderboard for a Pinfall Shootout tournament.
 */
export function computeShootoutLeaderboard(
  season: Season,
  teams: Team[],
  entries: SeasonEntry[],
  games: Game[],
): ShootoutEntry[] {
  const seasonTeams = teams.filter((t) => t.season_id === season.id);
  const seasonGames = games.filter((g) => g.season_id === season.id && g.game_type === 'tournament');

  const rows: Omit<ShootoutEntry, 'rank'>[] = seasonTeams.map((team) => {
    const memberIds = entries
      .filter((e) => e.season_id === season.id && e.team_id === team.id)
      .map((e) => e.player_id);

    const teamGames = seasonGames
      .filter((g) => memberIds.includes(g.player_id))
      .slice(0, season.games_per_match * Math.max(1, memberIds.length));

    const scratchTotal = teamGames.reduce((s, g) => s + g.scratch_score, 0);
    const handicapTotal = teamGames.reduce((s, g) => s + g.handicap_applied, 0);
    const totalPins = teamGames.reduce((s, g) => s + g.total_score, 0);
    const highGame = teamGames.reduce((m, g) => Math.max(m, g.scratch_score), 0);

    return {
      team,
      memberIds,
      gamesPlayed: teamGames.length,
      scratchTotal,
      handicapTotal,
      totalPins,
      highGame,
    };
  });

  rows.sort((a, b) => {
    if (b.totalPins !== a.totalPins) return b.totalPins - a.totalPins;
    return b.highGame - a.highGame;
  });

  return rows.map((r, idx) => ({ ...r, rank: idx + 1 }));
}

/**
 * Generates Top-4 Stepladder Finals matches (Seed 4 vs 3 -> Winner vs 2 -> Winner vs 1).
 */
export function generateStepladderMatches(
  seasonId: string,
  topFourSeedTeamIds: string[],
  startDateIso: string,
  idFactory: (prefix: string) => string = (p) => `${p}-${Math.random().toString(36).slice(2, 9)}`,
): Match[] {
  if (topFourSeedTeamIds.length < 2) return [];
  const baseMs = new Date(startDateIso).getTime();
  const hourMs = 3600 * 1000;

  if (topFourSeedTeamIds.length < 4) {
    return [
      {
        id: idFactory('sl'),
        season_id: seasonId,
        round_number: 2,
        home_team_id: topFourSeedTeamIds[0],
        away_team_id: topFourSeedTeamIds[1],
        scheduled_at: new Date(baseMs).toISOString(),
        status: 'scheduled',
        home_points: 0,
        away_points: 0,
        home_total_pins: 0,
        away_total_pins: 0,
        home_bonus_points: 0,
        away_bonus_points: 0,
        bonus_awards: [],
        score_status: 'none',
        bracket_round: 'Stepladder Final',
        bracket_slot: 1,
        next_match_id: null,
        is_hyped: true,
        hype_label: 'Stepladder Championship',
      },
    ];
  }

  const finalId = idFactory('sl');
  const semiId = idFactory('sl');
  const qfId = idFactory('sl');

  return [
    {
      id: qfId,
      season_id: seasonId,
      round_number: 2,
      home_team_id: topFourSeedTeamIds[2], // #3 seed
      away_team_id: topFourSeedTeamIds[3], // #4 seed
      scheduled_at: new Date(baseMs).toISOString(),
      status: 'scheduled',
      home_points: 0,
      away_points: 0,
      home_total_pins: 0,
      away_total_pins: 0,
      home_bonus_points: 0,
      away_bonus_points: 0,
      bonus_awards: [],
      score_status: 'none',
      bracket_round: 'Stepladder Match 1 (#3 vs #4)',
      bracket_slot: 2,
      next_match_id: semiId,
    },
    {
      id: semiId,
      season_id: seasonId,
      round_number: 3,
      home_team_id: topFourSeedTeamIds[1], // #2 seed
      away_team_id: 'TBD',
      scheduled_at: new Date(baseMs + hourMs).toISOString(),
      status: 'scheduled',
      home_points: 0,
      away_points: 0,
      home_total_pins: 0,
      away_total_pins: 0,
      home_bonus_points: 0,
      away_bonus_points: 0,
      bonus_awards: [],
      score_status: 'none',
      bracket_round: 'Stepladder Semifinal (#2 vs Winner)',
      bracket_slot: 2,
      next_match_id: finalId,
    },
    {
      id: finalId,
      season_id: seasonId,
      round_number: 4,
      home_team_id: topFourSeedTeamIds[0], // #1 seed
      away_team_id: 'TBD',
      scheduled_at: new Date(baseMs + 2 * hourMs).toISOString(),
      status: 'scheduled',
      home_points: 0,
      away_points: 0,
      home_total_pins: 0,
      away_total_pins: 0,
      home_bonus_points: 0,
      away_bonus_points: 0,
      bonus_awards: [],
      score_status: 'none',
      bracket_round: 'Stepladder Championship (#1 vs Winner)',
      bracket_slot: 1,
      next_match_id: null,
      is_hyped: true,
      hype_label: 'Stepladder Championship Final',
    },
  ];
}

/**
 * Computes head-to-head rivalry record between two players across league/tournament matches
 * and competitive challenges.
 */
export function computeHeadToHead(
  playerAId: string,
  playerBId: string,
  matches: Match[],
  challenges: Challenge[],
  entries: SeasonEntry[],
): HeadToHeadSummary {
  if (!playerAId || !playerBId || playerAId === playerBId) {
    return { wins: 0, losses: 0, ties: 0, totalMeetings: 0, avgPinMargin: 0, lastPlayedAt: null };
  }

  let wins = 0;
  let losses = 0;
  let ties = 0;
  let marginSum = 0;
  let lastPlayedAt: string | null = null;

  const trackDate = (iso?: string | null) => {
    if (!iso) return;
    if (!lastPlayedAt || new Date(iso).getTime() > new Date(lastPlayedAt).getTime()) {
      lastPlayedAt = iso;
    }
  };

  // League & Tournament Matches
  const teamMapBySeason = new Map<string, string>();
  for (const e of entries) {
    if (e.team_id) teamMapBySeason.set(`${e.season_id}::${e.player_id}`, e.team_id);
  }

  for (const m of matches) {
    if (m.status !== 'completed') continue;
    const teamA = teamMapBySeason.get(`${m.season_id}::${playerAId}`);
    const teamB = teamMapBySeason.get(`${m.season_id}::${playerBId}`);
    if (!teamA || !teamB || teamA === teamB) continue;

    const aIsHome = m.home_team_id === teamA && m.away_team_id === teamB;
    const aIsAway = m.away_team_id === teamA && m.home_team_id === teamB;
    if (!aIsHome && !aIsAway) continue;

    const aPins = aIsHome ? m.home_total_pins : m.away_total_pins;
    const bPins = aIsHome ? m.away_total_pins : m.home_total_pins;
    marginSum += aPins - bPins;
    trackDate(m.completed_at ?? m.scheduled_at);

    if (m.winner_team_id === teamA || (!m.winner_team_id && aPins > bPins)) wins += 1;
    else if (m.winner_team_id === teamB || (!m.winner_team_id && bPins > aPins)) losses += 1;
    else ties += 1;
  }

  // Competitive Challenges
  for (const c of challenges) {
    if (c.status !== 'completed') continue;
    const isDirect =
      (c.challenger_id === playerAId && c.opponent_id === playerBId) ||
      (c.challenger_id === playerBId && c.opponent_id === playerAId);
    if (!isDirect) continue;

    const aIsChallenger = c.challenger_id === playerAId;
    const aScore = aIsChallenger ? c.challenger_score ?? 0 : c.opponent_score ?? 0;
    const bScore = aIsChallenger ? c.opponent_score ?? 0 : c.challenger_score ?? 0;

    marginSum += aScore - bScore;
    trackDate(c.proposed_at);

    if (c.winner_id === playerAId || (!c.winner_id && aScore > bScore)) wins += 1;
    else if (c.winner_id === playerBId || (!c.winner_id && bScore > aScore)) losses += 1;
    else ties += 1;
  }

  const totalMeetings = wins + losses + ties;
  return {
    wins,
    losses,
    ties,
    totalMeetings,
    avgPinMargin: totalMeetings > 0 ? Math.round((marginSum / totalMeetings) * 10) / 10 : 0,
    lastPlayedAt,
  };
}

/**
 * Generates End-of-League / Tournament Awards & Trophy Room honors.
 */
export function computeCompetitionAwards(
  season: Season,
  standings: TeamStanding[],
  matches: Match[],
  games: Game[],
  entries: SeasonEntry[],
  profiles: Profile[],
): CompetitionAward[] {
  const awards: CompetitionAward[] = [];
  const seasonEntries = entries.filter((e) => e.season_id === season.id);
  const participantIds = Array.from(new Set(seasonEntries.map((e) => e.player_id)));
  const seasonGames = games.filter((g) => g.season_id === season.id && g.game_type === 'tournament');
  const getName = (id: string) => profiles.find((p) => p.id === id)?.display_name ?? 'Bowler';

  if (standings.length >= 1) {
    const first = standings[0];
    awards.push({
      id: 'champ',
      title: 'League Champion',
      emoji: '🏆',
      subtitle: first.team.name,
      recipientTeamId: first.team.id,
      recipientPlayerIds: first.memberIds,
      metricLabel: `${first.points} pts • ${first.totalPins} pins`,
    });
  }
  if (standings.length >= 2) {
    const second = standings[1];
    awards.push({
      id: 'runner-up',
      title: 'Runner-Up',
      emoji: '🥈',
      subtitle: second.team.name,
      recipientTeamId: second.team.id,
      recipientPlayerIds: second.memberIds,
      metricLabel: `${second.points} pts`,
    });
  }
  if (standings.length >= 3) {
    const third = standings[2];
    awards.push({
      id: 'third-place',
      title: 'Third Place',
      emoji: '🥉',
      subtitle: third.team.name,
      recipientTeamId: third.team.id,
      recipientPlayerIds: third.memberIds,
      metricLabel: `${third.points} pts`,
    });
  }

  if (seasonGames.length > 0) {
    const topGame = [...seasonGames].sort((a, b) => b.scratch_score - a.scratch_score)[0];
    awards.push({
      id: 'high-game',
      title: 'High Scratch Game',
      emoji: '🔥',
      subtitle: getName(topGame.player_id),
      recipientPlayerIds: [topGame.player_id],
      metricLabel: `${topGame.scratch_score} pins`,
    });

    // Spare Machine: highest spare count
    const spareTotals = new Map<string, number>();
    const gameCounts = new Map<string, number>();
    for (const g of seasonGames) {
      spareTotals.set(g.player_id, (spareTotals.get(g.player_id) ?? 0) + g.spares);
      gameCounts.set(g.player_id, (gameCounts.get(g.player_id) ?? 0) + 1);
    }
    const topSpareEntry = Array.from(spareTotals.entries()).sort((a, b) => b[1] - a[1])[0];
    if (topSpareEntry && topSpareEntry[1] > 0) {
      awards.push({
        id: 'spare-machine',
        title: 'Spare Machine',
        emoji: '🎯',
        subtitle: getName(topSpareEntry[0]),
        recipientPlayerIds: [topSpareEntry[0]],
        metricLabel: `${topSpareEntry[1]} spares`,
      });
    }

    // Most Improved: compare last 3 vs first 3 games (requires >= 4 games)
    let bestDelta = 0;
    let mostImprovedId: string | null = null;
    for (const pid of participantIds) {
      const pGames = seasonGames
        .filter((g) => g.player_id === pid)
        .sort((a, b) => new Date(a.played_at).getTime() - new Date(b.played_at).getTime());
      if (pGames.length < 4) continue;
      const firstAvg = pGames.slice(0, 2).reduce((s, g) => s + g.scratch_score, 0) / 2;
      const lastAvg = pGames.slice(-2).reduce((s, g) => s + g.scratch_score, 0) / 2;
      const delta = Math.round((lastAvg - firstAvg) * 10) / 10;
      if (delta > bestDelta) {
        bestDelta = delta;
        mostImprovedId = pid;
      }
    }
    if (mostImprovedId && bestDelta > 0) {
      awards.push({
        id: 'most-improved',
        title: 'Most Improved',
        emoji: '📈',
        subtitle: getName(mostImprovedId),
        recipientPlayerIds: [mostImprovedId],
        metricLabel: `+${bestDelta} avg surge`,
      });
    }

    // Iron Bowler: most matches/games played
    const topIron = Array.from(gameCounts.entries()).sort((a, b) => b[1] - a[1])[0];
    if (topIron && matches.some((m) => m.season_id === season.id && m.status === 'completed')) {
      awards.push({
        id: 'iron-bowler',
        title: 'Iron Bowler',
        emoji: '🛡️',
        subtitle: getName(topIron[0]),
        recipientPlayerIds: [topIron[0]],
        metricLabel: `${topIron[1]} games`,
      });
    }
  }

  return awards;
}

export function formatCurrency(cents: number, currency = 'NZD'): string {
  const amount = cents / 100;
  try {
    return new Intl.NumberFormat('en-NZ', {
      style: 'currency',
      currency,
      minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
    }).format(amount);
  } catch {
    return `$${amount.toFixed(2)} ${currency}`;
  }
}
