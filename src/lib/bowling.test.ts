import { describe, expect, it } from 'vitest';
import {
  DEFAULT_BONUS_RULES,
  DEFAULT_POINTS_CONFIG,
  advanceKnockoutWinner,
  analyzeFrames,
  analyzeMatchupChange,
  calculateFramesScore,
  calculateHandicap,
  computeHeadToHead,
  computePlayerSeasonStatus,
  computePlayerStats,
  computeStandings,
  generateKnockoutBracket,
  generateRoundRobinMatches,
  recalculateMatchFromGames,
} from './bowling';
import { evaluatePlayerAchievements } from './achievements';
import {
  buildGoogleCalendarUrl,
  buildIcsContent,
  buildOutlookCalendarUrl,
  extractYouTubeId,
} from './calendar';
import { computeNextMoves } from './nextMoves';
import { createInitialDemoState } from './demoData';
import type { Challenge, FrameInput, Game, Match, Season, SeasonEntry, Team } from '@/types/database';

describe('calculateFramesScore', () => {
  it('scores a perfect 300 game (12 strikes)', () => {
    const frames: FrameInput[] = [
      ...Array.from({ length: 9 }, (_, i) => ({ frameNumber: i + 1, rolls: ['X'] })),
      { frameNumber: 10, rolls: ['X', 'X', 'X'] },
    ];
    const result = calculateFramesScore(frames);
    expect(result.totalScore).toBe(300);
    expect(result.strikes).toBe(12);
    expect(result.spares).toBe(0);
    expect(result.opens).toBe(0);
    expect(result.isComplete).toBe(true);
    expect(result.frameTotals[9]).toBe(300);
  });

  it('scores an all-spare game (5/ across all frames + 5 bonus = 150)', () => {
    const frames: FrameInput[] = [
      ...Array.from({ length: 9 }, (_, i) => ({ frameNumber: i + 1, rolls: ['5', '/'] })),
      { frameNumber: 10, rolls: ['5', '/', '5'] },
    ];
    const result = calculateFramesScore(frames);
    expect(result.totalScore).toBe(150);
    expect(result.strikes).toBe(0);
    expect(result.spares).toBe(10);
    expect(result.opens).toBe(0);
    expect(result.isComplete).toBe(true);
  });

  it('scores an all-gutter 0 game', () => {
    const frames: FrameInput[] = Array.from({ length: 10 }, (_, i) => ({
      frameNumber: i + 1,
      rolls: ['-', '-'],
    }));
    const result = calculateFramesScore(frames);
    expect(result.totalScore).toBe(0);
    expect(result.opens).toBe(10);
    expect(result.isComplete).toBe(true);
  });

  it('scores a realistic mixed game accurately', () => {
    const frames: FrameInput[] = [
      { frameNumber: 1, rolls: ['X'] },
      { frameNumber: 2, rolls: ['7', '/'] },
      { frameNumber: 3, rolls: ['9', '-'] },
      { frameNumber: 4, rolls: ['X'] },
      { frameNumber: 5, rolls: ['8', '/'] },
      { frameNumber: 6, rolls: ['X'] },
      { frameNumber: 7, rolls: ['X'] },
      { frameNumber: 8, rolls: ['9', '-'] },
      { frameNumber: 9, rolls: ['7', '2'] },
      { frameNumber: 10, rolls: ['X', '8', '/'] },
    ];
    const result = calculateFramesScore(frames);
    expect(result.totalScore).toBe(174);
    expect(result.frameTotals).toEqual([20, 39, 48, 68, 88, 117, 136, 145, 154, 174]);
    expect(result.isComplete).toBe(true);
  });
});

describe('analyzeFrames', () => {
  it('detects Hambone, Turkey, Clean Game, and Perfect 300', () => {
    const hamboneClean: FrameInput[] = [
      { frameNumber: 1, rolls: ['9', '/'] },
      { frameNumber: 2, rolls: ['X'] },
      { frameNumber: 3, rolls: ['X'] },
      { frameNumber: 4, rolls: ['X'] },
      { frameNumber: 5, rolls: ['X'] },
      { frameNumber: 6, rolls: ['8', '/'] },
      { frameNumber: 7, rolls: ['9', '/'] },
      { frameNumber: 8, rolls: ['X'] },
      { frameNumber: 9, rolls: ['8', '/'] },
      { frameNumber: 10, rolls: ['X', '9', '/'] },
    ];
    const res = analyzeFrames(hamboneClean);
    expect(res.maxStrikeStreak).toBe(4);
    expect(res.hasTurkey).toBe(true);
    expect(res.hasHambone).toBe(true);
    expect(res.hasFiveBagger).toBe(false);
    expect(res.isCleanGame).toBe(true);
    expect(res.isPerfectGame).toBe(false);

    const perfect: FrameInput[] = [
      ...Array.from({ length: 9 }, (_, i) => ({ frameNumber: i + 1, rolls: ['X'] })),
      { frameNumber: 10, rolls: ['X', 'X', 'X'] },
    ];
    const pRes = analyzeFrames(perfect);
    expect(pRes.maxStrikeStreak).toBe(12);
    expect(pRes.isPerfectGame).toBe(true);
    expect(pRes.isCleanGame).toBe(true);
  });
});

describe('calculateHandicap & official vs practice stats', () => {
  it('returns 0 in scratch mode', () => {
    expect(
      calculateHandicap(145, {
        scoring_mode: 'scratch',
        handicap_basis: 200,
        handicap_percent: 80,
      }),
    ).toBe(0);
  });

  it('computes floored handicap and clamps to 0 when average exceeds basis', () => {
    expect(
      calculateHandicap(163, {
        scoring_mode: 'handicap',
        handicap_basis: 200,
        handicap_percent: 80,
      }),
    ).toBe(29);

    expect(
      calculateHandicap(215, {
        scoring_mode: 'handicap',
        handicap_basis: 200,
        handicap_percent: 80,
      }),
    ).toBe(0);
  });

  it('excludes practice games and unconfirmed challenges from officialAverage & currentHandicap', () => {
    const season: Season = {
      id: 's-hcp',
      league_id: 'l1',
      name: 'HCP Test',
      format: 'singles',
      status: 'active',
      start_date: '2026-01-01',
      end_date: '2026-03-01',
      total_rounds: 6,
      current_round: 1,
      games_per_match: 3,
      scoring_mode: 'handicap',
      handicap_basis: 200,
      handicap_percent: 80,
      entry_fee_cents: 0,
      currency: 'NZD',
      created_at: '',
    };

    const games: Game[] = [
      {
        id: 'g-prac',
        player_id: 'p1',
        game_type: 'practice',
        game_number: 1,
        scratch_score: 260,
        handicap_applied: 0,
        total_score: 260,
        strikes: 8,
        spares: 2,
        opens: 0,
        is_official: false,
        ocr_parsed: false,
        played_at: '2026-02-02T10:00:00Z',
        created_at: '',
      },
      {
        id: 'g-pend-chal',
        player_id: 'p1',
        game_type: 'challenge',
        game_number: 1,
        scratch_score: 240,
        handicap_applied: 0,
        total_score: 240,
        strikes: 7,
        spares: 2,
        opens: 1,
        is_official: true,
        verification_status: 'pending',
        ocr_parsed: false,
        played_at: '2026-02-02T11:00:00Z',
        created_at: '',
      },
      {
        id: 'g-off-1',
        player_id: 'p1',
        game_type: 'tournament',
        game_number: 1,
        scratch_score: 150,
        handicap_applied: 0,
        total_score: 150,
        strikes: 3,
        spares: 4,
        opens: 3,
        is_official: true,
        verification_status: 'verified',
        ocr_parsed: false,
        played_at: '2026-02-01T19:00:00Z',
        created_at: '',
      },
      {
        id: 'g-off-2',
        player_id: 'p1',
        game_type: 'challenge',
        challenge_id: 'ch-1',
        game_number: 1,
        scratch_score: 170,
        handicap_applied: 0,
        total_score: 170,
        strikes: 4,
        spares: 4,
        opens: 2,
        is_official: true,
        verification_status: 'verified',
        ocr_parsed: false,
        played_at: '2026-02-01T20:00:00Z',
        created_at: '',
      },
    ];

    // With only 2 rated matches, handicap stays in establishing mode (0)
    const nowEstablishing = new Date('2026-02-05T12:00:00Z').getTime();
    const statsEst = computePlayerStats('p1', games, season, [], nowEstablishing);
    expect(statsEst.officialGamesCount).toBe(2);
    expect(statsEst.practiceGamesCount).toBe(1);
    expect(statsEst.officialAverage).toBe(160);
    expect(statsEst.practiceAverage).toBe(260);
    expect(statsEst.handicapStatus).toBe('establishing');
    expect(statsEst.matchesNeededForHandicap).toBe(1);
    expect(statsEst.currentHandicap).toBe(0);

    // Adding a 3rd rated match unlocks handicap immediately
    const withThird: Game[] = [
      ...games,
      {
        id: 'g-off-3',
        player_id: 'p1',
        game_type: 'tournament',
        match_id: 'm-3',
        game_number: 1,
        scratch_score: 160,
        handicap_applied: 0,
        total_score: 160,
        strikes: 4,
        spares: 3,
        opens: 3,
        is_official: true,
        verification_status: 'verified',
        ocr_parsed: false,
        played_at: '2026-02-03T19:00:00Z',
        created_at: '',
      },
    ];
    const statsActive = computePlayerStats('p1', withThird, season, [], nowEstablishing);
    expect(statsActive.handicapStatus).toBe('established');
    expect(statsActive.handicapAverage).toBe(160);
    expect(statsActive.currentHandicap).toBe(32); // floor((200 - 160) * 0.8) = 32
  });

  it('uses best 3 of last 5 rated 3-game matches and handles 90-day inactivity reset & nudges', () => {
    const season: Season = {
      id: 's-hcp2',
      league_id: 'l1',
      name: 'Best 3 of 5',
      format: 'singles',
      status: 'active',
      start_date: '2026-01-01',
      end_date: '2026-12-31',
      total_rounds: 12,
      current_round: 1,
      games_per_match: 3,
      scoring_mode: 'handicap',
      handicap_basis: 200,
      handicap_percent: 80,
      entry_fee_cents: 0,
      currency: 'NZD',
      created_at: '',
    };

    const makeMatchGames = (matchId: string, dayOffset: number, scorePerGame: number): Game[] => {
      const playedAt = new Date(Date.UTC(2026, 0, 1 + dayOffset, 19, 0, 0)).toISOString();
      return [1, 2, 3].map((gNum) => ({
        id: `${matchId}-g${gNum}`,
        player_id: 'p1',
        game_type: 'tournament',
        season_id: 's-hcp2',
        match_id: matchId,
        game_number: gNum,
        scratch_score: scorePerGame,
        handicap_applied: 0,
        total_score: scorePerGame,
        strikes: 4,
        spares: 4,
        opens: 2,
        is_official: true,
        verification_status: 'verified',
        ocr_parsed: false,
        played_at: playedAt,
        created_at: playedAt,
      }));
    };

    // 5 rated matches: avgs 140, 160, 180, 190, 200 -> best 3 are 180, 190, 200 (avg 190)
    const fiveMatches = [
      ...makeMatchGames('m1', 0, 140),
      ...makeMatchGames('m2', 7, 160),
      ...makeMatchGames('m3', 14, 180),
      ...makeMatchGames('m4', 21, 190),
      ...makeMatchGames('m5', 28, 200),
    ];
    const day30Ms = Date.UTC(2026, 0, 31, 19, 0, 0);
    const s5 = computePlayerStats('p1', fiveMatches, season, [], day30Ms);
    expect(s5.handicapStatus).toBe('established');
    expect(s5.handicapAverage).toBe(190);
    expect(s5.currentHandicap).toBe(8); // floor((200 - 190) * 0.8) = 8

    // 6th match (150) pushes m1 (140) out of last-5 window -> best 3 of [160, 180, 190, 200, 150] still 190
    // 7th match (210) pushes m2 (160) out -> best 3 of [180, 190, 200, 150, 210] = [190, 200, 210] = 200 -> hcp 0
    const sevenMatches = [
      ...fiveMatches,
      ...makeMatchGames('m6', 35, 150),
      ...makeMatchGames('m7', 42, 210),
    ];
    const day45Ms = Date.UTC(2026, 1, 15, 19, 0, 0);
    const s7 = computePlayerStats('p1', sevenMatches, season, [], day45Ms);
    expect(s7.handicapAverage).toBe(200);
    expect(s7.currentHandicap).toBe(0);

    // 80 days after last match (day 42 + 80 = day 122) -> expiring_soon (10 days left)
    const day122Ms = Date.UTC(2026, 0, 1 + 42 + 80, 19, 0, 0);
    const sExpiring = computePlayerStats('p1', sevenMatches, season, [], day122Ms);
    expect(sExpiring.handicapStatus).toBe('expiring_soon');
    expect(sExpiring.daysUntilHandicapReset).toBe(10);

    const demo = createInitialDemoState();
    const chloeMoves = computeNextMoves('u-chloe', demo);
    expect(chloeMoves.some((m) => m.kind === 'handicap_expiring')).toBe(true);

    // 95 days after last match -> expired, handicap resets to 0
    const day137Ms = Date.UTC(2026, 0, 1 + 42 + 95, 19, 0, 0);
    const sExpired = computePlayerStats('p1', sevenMatches, season, [], day137Ms);
    expect(sExpired.handicapStatus).toBe('expired');
    expect(sExpired.currentHandicap).toBe(0);
    expect(sExpired.handicapAverage).toBe(0);
    expect(sExpired.matchesNeededForHandicap).toBe(3);

    // Playing 1 match after a >90-day gap starts fresh establishing cycle (1/3)
    const afterReset = [...sevenMatches, ...makeMatchGames('m8', 140, 175)];
    const day141Ms = Date.UTC(2026, 0, 1 + 141, 19, 0, 0);
    const sFresh = computePlayerStats('p1', afterReset, season, [], day141Ms);
    expect(sFresh.handicapStatus).toBe('establishing');
    expect(sFresh.ratedMatchesInCycle).toBe(1);
    expect(sFresh.matchesNeededForHandicap).toBe(2);
    expect(sFresh.currentHandicap).toBe(0);
  });
});

describe('standings, behind-in-games & round-robin', () => {
  const season: Season = {
    id: 's1',
    league_id: 'l1',
    name: 'Test Doubles',
    format: 'doubles',
    status: 'active',
    start_date: '2026-10-01',
    end_date: '2026-12-20',
    total_rounds: 6,
    current_round: 3,
    games_per_match: 3,
    scoring_mode: 'handicap',
    handicap_basis: 200,
    handicap_percent: 80,
    entry_fee_cents: 4000,
    currency: 'NZD',
    created_at: '2026-10-01T00:00:00Z',
  };

  const teams: Team[] = [
    { id: 't1', season_id: 's1', name: 'Pin Crushers', captain_id: 'p1', invite_code: 'PIN1', is_looking_for_partner: false, created_at: '' },
    { id: 't2', season_id: 's1', name: 'Split Happens', captain_id: 'p2', invite_code: 'SPL2', is_looking_for_partner: false, created_at: '' },
  ];

  const entries: SeasonEntry[] = [
    { id: 'e1', season_id: 's1', player_id: 'p1', team_id: 't1', payment_status: 'paid', entered_at: '' },
    { id: 'e2', season_id: 's1', player_id: 'p2', team_id: 't2', payment_status: 'paid', entered_at: '' },
  ];

  const matches: Match[] = [
    {
      id: 'm1',
      season_id: 's1',
      round_number: 1,
      home_team_id: 't1',
      away_team_id: 't2',
      status: 'completed',
      home_points: 2,
      away_points: 0,
      home_total_pins: 1120,
      away_total_pins: 1040,
      winner_team_id: 't1',
    },
    {
      id: 'm2',
      season_id: 's1',
      round_number: 2,
      home_team_id: 't2',
      away_team_id: 't1',
      status: 'scheduled',
      home_points: 0,
      away_points: 0,
      home_total_pins: 0,
      away_total_pins: 0,
    },
    {
      id: 'm3',
      season_id: 's1',
      round_number: 3,
      home_team_id: 't1',
      away_team_id: 't2',
      status: 'scheduled',
      home_points: 0,
      away_points: 0,
      home_total_pins: 0,
      away_total_pins: 0,
    },
  ];

  const games: Game[] = [
    {
      id: 'g1',
      player_id: 'p1',
      game_type: 'tournament',
      season_id: 's1',
      match_id: 'm1',
      game_number: 1,
      scratch_score: 195,
      handicap_applied: 10,
      total_score: 205,
      strikes: 5,
      spares: 3,
      opens: 2,
      ocr_parsed: false,
      played_at: '2026-10-10T18:00:00Z',
      created_at: '',
    },
  ];

  it('ranks teams correctly and detects overdue matches', () => {
    const standings = computeStandings(season, teams, entries, matches, games);
    expect(standings[0].team.id).toBe('t1');
    expect(standings[0].rank).toBe(1);
    expect(standings[0].points).toBe(2);

    const status = computePlayerSeasonStatus('p1', season, teams, entries, matches, standings);
    expect(status.isBehind).toBe(true);
    expect(status.overdueMatches).toHaveLength(1);
    expect(status.currentRoundMatch?.id).toBe('m3');
    expect(status.currentRoundResult).toBe('pending');
  });

  it('generates round-robin matches cleanly for even and odd team counts', () => {
    const evenMatches = generateRoundRobinMatches('s1', ['a', 'b', 'c', 'd'], '2026-10-01T19:00:00Z');
    expect(evenMatches).toHaveLength(6);
    expect(evenMatches.every((m) => m.home_team_id !== m.away_team_id)).toBe(true);

    const oddMatches = generateRoundRobinMatches('s1', ['a', 'b', 'c', 'd', 'e'], '2026-10-01T19:00:00Z');
    expect(oddMatches).toHaveLength(10);
    expect(oddMatches.every((m) => m.home_team_id !== m.away_team_id)).toBe(true);
  });
});

describe('recalculateMatchFromGames with per_game_series & bonus rules', () => {
  const entries: SeasonEntry[] = [
    { id: 'e1', season_id: 's1', player_id: 'p1', team_id: 't1', payment_status: 'paid', entered_at: '' },
    { id: 'e2', season_id: 's1', player_id: 'p2', team_id: 't2', payment_status: 'paid', entered_at: '' },
  ];

  const season: Season = {
    id: 's1',
    league_id: 'l1',
    name: 'Bonus League',
    format: 'singles',
    status: 'active',
    start_date: '2026-10-01',
    end_date: '2026-12-01',
    total_rounds: 6,
    current_round: 1,
    games_per_match: 3,
    scoring_mode: 'scratch',
    handicap_basis: 200,
    handicap_percent: 80,
    points_mode: 'per_game_series',
    points_config: DEFAULT_POINTS_CONFIG,
    bonus_rules: DEFAULT_BONUS_RULES,
    entry_fee_cents: 0,
    currency: 'NZD',
    created_at: '',
  };

  const baseMatch: Match = {
    id: 'm10',
    season_id: 's1',
    round_number: 1,
    home_team_id: 't1',
    away_team_id: 't2',
    status: 'booked',
    home_points: 0,
    away_points: 0,
    home_total_pins: 0,
    away_total_pins: 0,
  };

  const makeGame = (
    id: string,
    player_id: string,
    game_number: number,
    total_score: number,
    extra: Partial<Game> = {},
  ): Game => ({
    id,
    player_id,
    game_type: 'tournament',
    season_id: 's1',
    match_id: 'm10',
    game_number,
    scratch_score: total_score,
    handicap_applied: 0,
    total_score,
    strikes: 4,
    spares: 4,
    opens: 2,
    ocr_parsed: false,
    played_at: '2026-11-01T19:00:00Z',
    created_at: '',
    ...extra,
  });

  it('keeps match open in_progress with 0 points when draft games are uploaded', () => {
    const games = [makeGame('g1', 'p1', 1, 210), makeGame('g2', 'p2', 1, 195)];
    const draft = recalculateMatchFromGames(baseMatch, games, entries, false);

    expect(draft.status).toBe('in_progress');
    expect(draft.home_total_pins).toBe(210);
    expect(draft.away_total_pins).toBe(195);
    expect(draft.home_points).toBe(0);
    expect(draft.away_points).toBe(0);
    expect(draft.winner_team_id).toBeNull();
  });

  it('computes per-game wins, series bonus, and auto-detected bonus points', () => {
    const games = [
      // Home wins Game 1 & 2 + Series, converts 2 splits (+1) and rolls a turkey (+1) -> 2 + 2 + 2 = 6 pts
      makeGame('h1', 'p1', 1, 210, { splits_converted: 2, max_strike_streak: 3 }),
      makeGame('h2', 'p1', 2, 190),
      makeGame('h3', 'p1', 3, 180),
      // Away wins Game 3 (1 pt) and bowls a clean game (+1) -> 2 pts
      makeGame('a1', 'p2', 1, 180),
      makeGame('a2', 'p2', 2, 175),
      makeGame('a3', 'p2', 3, 205, { is_clean_game: true }),
    ];

    const completed = recalculateMatchFromGames(baseMatch, games, entries, true, season);
    expect(completed.status).toBe('completed');
    expect(completed.home_total_pins).toBe(580);
    expect(completed.away_total_pins).toBe(560);
    expect(completed.home_bonus_points).toBe(2); // 2*0.5 splits + 1 turkey
    expect(completed.away_bonus_points).toBe(1); // clean game
    expect(completed.home_points).toBe(6); // 2 game wins + 2 series + 2 bonus
    expect(completed.away_points).toBe(2); // 1 game win + 1 bonus
    expect(completed.winner_team_id).toBe('t1');
  });
});

describe('analyzeMatchupChange warnings', () => {
  const season: Season = {
    id: 's1',
    league_id: 'l1',
    name: 'Safety Check',
    format: 'singles',
    status: 'active',
    start_date: '2026-10-01',
    end_date: '2026-12-01',
    total_rounds: 3,
    current_round: 1,
    games_per_match: 3,
    scoring_mode: 'handicap',
    handicap_basis: 200,
    handicap_percent: 80,
    entry_fee_cents: 0,
    currency: 'NZD',
    created_at: '',
  };

  const teams: Team[] = [
    { id: 't1', season_id: 's1', name: 'A', captain_id: 'p1', invite_code: 'A', is_looking_for_partner: false, created_at: '' },
    { id: 't2', season_id: 's1', name: 'B', captain_id: 'p2', invite_code: 'B', is_looking_for_partner: false, created_at: '' },
    { id: 't3', season_id: 's1', name: 'C', captain_id: 'p3', invite_code: 'C', is_looking_for_partner: false, created_at: '' },
    { id: 't4', season_id: 's1', name: 'D', captain_id: 'p4', invite_code: 'D', is_looking_for_partner: false, created_at: '' },
  ];

  const matches: Match[] = [
    { id: 'm1', season_id: 's1', round_number: 1, home_team_id: 't1', away_team_id: 't2', status: 'scheduled', home_points: 0, away_points: 0, home_total_pins: 0, away_total_pins: 0 },
    { id: 'm2', season_id: 's1', round_number: 1, home_team_id: 't3', away_team_id: 't4', status: 'scheduled', home_points: 0, away_points: 0, home_total_pins: 0, away_total_pins: 0 },
    { id: 'm3', season_id: 's1', round_number: 2, home_team_id: 't1', away_team_id: 't3', status: 'scheduled', home_points: 0, away_points: 0, home_total_pins: 0, away_total_pins: 0 },
  ];

  it('flags double-booking, displaced teams, and repeat-opponent skew', () => {
    const warnings = analyzeMatchupChange(season, matches, teams, 'm1', 't1', 't3');
    const codes = warnings.map((w) => w.code);
    expect(codes).toContain('double_booked');
    expect(codes).toContain('displaced_team_bye');
    expect(codes).toContain('repeat_opponent_skew');
  });
});

describe('knockout bracket & head-to-head', () => {
  it('generates a knockout bracket with byes and advances winners', () => {
    let counter = 0;
    const bracket = generateKnockoutBracket(
      'tourn-1',
      ['t1', 't2', 't3'],
      '2026-12-10T19:00:00Z',
      (p) => `${p}-${++counter}`,
    );
    // 3 teams -> size 4 -> 2 R1 matches + 1 Final = 3 matches
    expect(bracket).toHaveLength(3);
    const finalMatch = bracket.find((m) => m.bracket_round === 'Final');
    expect(finalMatch).toBeDefined();
    // 1 bye should already be auto-advanced into final
    expect(finalMatch!.home_team_id === 't1' || finalMatch!.away_team_id === 't1').toBe(true);

    const sfMatch = bracket.find((m) => m.round_number === 1 && m.status !== 'completed')!;
    const advanced = advanceKnockoutWinner(bracket, {
      ...sfMatch,
      status: 'completed',
      winner_team_id: sfMatch.home_team_id,
    });
    const updatedFinal = advanced.find((m) => m.id === finalMatch!.id)!;
    expect(updatedFinal.home_team_id).not.toBe('TBD');
    expect(updatedFinal.away_team_id).not.toBe('TBD');
  });

  it('computes head-to-head rivalry record across matches and challenges', () => {
    const entries: SeasonEntry[] = [
      { id: 'e1', season_id: 's1', player_id: 'p1', team_id: 't1', payment_status: 'paid', entered_at: '' },
      { id: 'e2', season_id: 's1', player_id: 'p2', team_id: 't2', payment_status: 'paid', entered_at: '' },
    ];
    const matches: Match[] = [
      {
        id: 'm1',
        season_id: 's1',
        round_number: 1,
        home_team_id: 't1',
        away_team_id: 't2',
        status: 'completed',
        home_points: 2,
        away_points: 0,
        home_total_pins: 600,
        away_total_pins: 550,
        winner_team_id: 't1',
        completed_at: '2026-11-01T20:00:00Z',
      },
    ];
    const challenges: Challenge[] = [
      {
        id: 'c1',
        challenger_id: 'p1',
        opponent_id: 'p2',
        format: '1v1',
        challenge_mode: 'competitive',
        proposed_at: '2026-11-10T19:00:00Z',
        alley_name: 'Metro Lanes',
        games_count: 3,
        status: 'completed',
        challenger_score: 520,
        opponent_score: 540,
        winner_id: 'p2',
        created_at: '',
      },
    ];

    const h2h = computeHeadToHead('p1', 'p2', matches, challenges, entries);
    expect(h2h.totalMeetings).toBe(2);
    expect(h2h.wins).toBe(1);
    expect(h2h.losses).toBe(1);
    expect(h2h.avgPinMargin).toBe(15); // (+50 + -20)/2
  });
});

describe('calendar, youtube, achievements & nextMoves', () => {
  it('builds Google, Outlook, and ICS links and extracts YouTube IDs', () => {
    const ev = {
      title: 'High-Rollers Match',
      location: 'Metro Lanes',
      description: 'Round 4',
      startsAtIso: '2026-12-15T19:00:00.000Z',
    };
    expect(buildGoogleCalendarUrl(ev)).toContain('calendar.google.com/calendar/render');
    expect(buildOutlookCalendarUrl(ev)).toContain('outlook.live.com/calendar');
    const ics = buildIcsContent(ev);
    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('SUMMARY:High-Rollers Match');

    expect(extractYouTubeId('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(extractYouTubeId('https://youtu.be/dQw4w9WgXcQ?t=12')).toBe('dQw4w9WgXcQ');
    expect(extractYouTubeId('https://youtube.com/shorts/abcDEF123')).toBe('abcDEF123');
    expect(extractYouTubeId('not a url')).toBeNull();
  });

  it('evaluates achievements and prioritized next moves on demo state', () => {
    const demo = createInitialDemoState();
    const alexAchievements = evaluatePlayerAchievements('u-alex', demo);
    expect(alexAchievements.length).toBe(18);
    expect(alexAchievements.some((a) => a.id === 'first_roll' && a.unlocked)).toBe(true);

    const samMoves = computeNextMoves('u-sam', demo);
    expect(samMoves.length).toBeGreaterThan(0);
    // Priorities should be strictly non-decreasing
    for (let i = 1; i < samMoves.length; i++) {
      expect(samMoves[i].priority).toBeGreaterThanOrEqual(samMoves[i - 1].priority);
    }
  });
});
