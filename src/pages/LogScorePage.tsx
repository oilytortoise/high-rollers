import React, { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Camera, CheckCircle2, Edit3, Grid, Minus, Plus, ShieldCheck, Sparkles, Upload } from 'lucide-react';
import { useAppData } from '@/context/AppDataContext';
import {
  analyzeFrames,
  computePlayerStats,
  evaluateMatchBonusAwards,
} from '@/lib/bowling';
import { createEmptyFrames, ScorecardGrid } from '@/components/ScorecardGrid';
import { ScoresheetScanner } from '@/components/ScoresheetScanner';
import type { FrameInput, Game, GameType } from '@/types/database';

type EntryTab = 'scan' | 'quick' | 'frames';

function getScoreHype(score: number): { label: string; badgeClass: string } {
  if (score >= 300) {
    return {
      label: 'PERFECT 300!! 👑',
      badgeClass: 'bg-teal-500 text-white border-teal-600',
    };
  }
  if (score >= 200) {
    return {
      label: '200 Club! On Fire! 🔥',
      badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-300',
    };
  }
  if (score >= 170) {
    return {
      label: 'Crushing It! 🎯',
      badgeClass: 'bg-teal-100 text-teal-800 border-teal-300',
    };
  }
  if (score >= 140) {
    return {
      label: 'Solid Rolling! 🎳',
      badgeClass: 'bg-sky-100 text-sky-800 border-sky-300',
    };
  }
  return {
    label: 'Warming Up! 💪',
    badgeClass: 'bg-[#FAF6EE] text-[#5A6478] border-[#E6DFD2]',
  };
}

export const LogScorePage: React.FC = () => {
  const { state, currentUser, logGame, uploadMediaFile } = useAppData();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const preselectedMatchId = searchParams.get('matchId') || '';
  const initialTabParam = searchParams.get('tab') as EntryTab | null;

  const [entryTab, setEntryTab] = useState<EntryTab>(
    initialTabParam && ['scan', 'quick', 'frames'].includes(initialTabParam)
      ? initialTabParam
      : 'scan',
  );
  const [gameType, setGameType] = useState<GameType>(
    preselectedMatchId ? 'tournament' : 'practice',
  );
  const [matchId, setMatchId] = useState<string>(preselectedMatchId);
  const [challengeId, setChallengeId] = useState<string>('');
  const [gameNumber, setGameNumber] = useState<number>(1);
  const [scratchScore, setScratchScore] = useState<number>(175);
  const [strikes, setStrikes] = useState<number>(4);
  const [spares, setSpares] = useState<number>(4);
  const [opens, setOpens] = useState<number>(2);
  const [splitsConverted, setSplitsConverted] = useState<number>(0);
  const [maxStrikeStreak, setMaxStrikeStreak] = useState<number>(0);
  const [isCleanGame, setIsCleanGame] = useState<boolean>(false);
  const [frames, setFrames] = useState<FrameInput[]>(() => createEmptyFrames());
  const [alleyName, setAlleyName] = useState<string>(
    currentUser?.home_alley || 'Metro Lanes',
  );
  const [playedAt, setPlayedAt] = useState<string>(() => {
    const d = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  });
  const [notes, setNotes] = useState<string>('');
  const [shareToFeed, setShareToFeed] = useState<boolean>(false);
  const [markMatchCompleted, setMarkMatchCompleted] = useState<boolean>(true);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [ocrParsed, setOcrParsed] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [savedBanner, setSavedBanner] = useState<boolean>(false);

  const myOpenMatches = useMemo(() => {
    if (!currentUser) return [];
    const myTeamIds = new Set(
      state.seasonEntries
        .filter((e) => e.player_id === currentUser.id && e.team_id)
        .map((e) => e.team_id as string),
    );
    return state.matches.filter(
      (m) =>
        m.status !== 'completed' &&
        (myTeamIds.has(m.home_team_id) || myTeamIds.has(m.away_team_id)),
    );
  }, [state.seasonEntries, state.matches, currentUser]);

  const activeChallenges = useMemo(
    () =>
      state.challenges.filter(
        (c) =>
          c.status === 'accepted' &&
          (c.challenger_id === currentUser?.id || c.opponent_id === currentUser?.id),
      ),
    [state.challenges, currentUser?.id],
  );

  const selectedMatch = state.matches.find((m) => m.id === matchId) ?? null;
  const selectedSeason = selectedMatch
    ? state.seasons.find((s) => s.id === selectedMatch.season_id) ?? null
    : state.seasons.find((s) => s.status === 'active') ?? null;

  const playerStats = useMemo(() => {
    if (!currentUser) return null;
    return computePlayerStats(currentUser.id, state.games, selectedSeason, state.challenges);
  }, [currentUser, state.games, selectedSeason, state.challenges]);

  const handicapPreview = useMemo(() => {
    if (!playerStats || gameType !== 'tournament' || !selectedSeason) return 0;
    return playerStats.currentHandicap;
  }, [playerStats, gameType, selectedSeason]);

  const bonusPreview = useMemo(() => {
    if (gameType !== 'tournament' || !selectedSeason?.bonus_rules?.length) return [];
    const draftGame: Game = {
      id: 'preview',
      player_id: currentUser?.id ?? 'p',
      game_type: 'tournament',
      game_number: gameNumber,
      scratch_score: scratchScore,
      handicap_applied: handicapPreview,
      total_score: scratchScore + handicapPreview,
      strikes,
      spares,
      opens,
      splits_converted: splitsConverted,
      max_strike_streak: maxStrikeStreak,
      is_clean_game: isCleanGame,
      frames: frames.some((f) => f.rolls.length > 0) ? frames : null,
      ocr_parsed: ocrParsed,
      played_at: new Date().toISOString(),
      created_at: '',
    };
    return evaluateMatchBonusAwards('preview-team', [draftGame], selectedSeason.bonus_rules);
  }, [
    gameType,
    selectedSeason,
    currentUser?.id,
    gameNumber,
    scratchScore,
    handicapPreview,
    strikes,
    spares,
    opens,
    splitsConverted,
    maxStrikeStreak,
    isCleanGame,
    frames,
    ocrParsed,
  ]);

  const handleFramesChange = (nextFrames: FrameInput[]) => {
    setFrames(nextFrames);
    const res = analyzeFrames(nextFrames);
    setScratchScore(res.totalScore);
    setStrikes(res.strikes);
    setSpares(res.spares);
    setOpens(res.opens);
    setMaxStrikeStreak(res.maxStrikeStreak);
    setIsCleanGame(res.isCleanGame);
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = await uploadMediaFile('scoresheets', file);
    setPhotoUrl(url);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const clampedScore = Math.max(0, Math.min(300, Number(scratchScore) || 0));
      await logGame({
        game_type: gameType,
        season_id: gameType === 'tournament' ? selectedSeason?.id ?? null : null,
        match_id: gameType === 'tournament' && matchId ? matchId : null,
        challenge_id: gameType === 'challenge' && challengeId ? challengeId : null,
        game_number: gameNumber,
        scratch_score: clampedScore,
        strikes: Math.max(0, Math.min(12, strikes)),
        spares: Math.max(0, Math.min(11, spares)),
        opens: Math.max(0, Math.min(10, opens)),
        splits_converted: Math.max(0, splitsConverted),
        max_strike_streak: maxStrikeStreak,
        is_clean_game: isCleanGame,
        frames: frames.some((f) => f.rolls.length > 0) ? frames : null,
        alley_name: alleyName,
        scoresheet_image_url: photoUrl,
        ocr_parsed: ocrParsed,
        played_at: new Date(playedAt).toISOString(),
        notes,
        shareToFeed,
        markMatchCompleted: gameType === 'tournament' && Boolean(matchId) && markMatchCompleted,
      });
      setSavedBanner(true);
      setTimeout(() => {
        navigate(gameType === 'tournament' ? '/compete?tab=standings' : '/');
      }, 900);
    } finally {
      setSaving(false);
    }
  };

  const getTeamName = (id: string) => state.teams.find((t) => t.id === id)?.name ?? 'Team';
  const hype = getScoreHype(scratchScore);

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      <div>
        <h1 className="font-display font-bold text-2xl sm:text-3xl text-[#1E2433]">
          Log a Game 🎳
        </h1>
        <p className="text-xs sm:text-sm text-[#5A6478] font-medium">
          Snap a printed sheet or tap in your frames — practice, competitive match, or league night.
        </p>
      </div>

      {savedBanner && (
        <div className="p-4 rounded-2xl bg-emerald-50 border-2 border-emerald-300 text-emerald-800 flex items-center gap-2 text-sm font-bold shadow-xs">
          <CheckCircle2 className="h-5 w-5 text-emerald-600" />
          Score locked in! Nice rolling! 🎉
        </div>
      )}

      {/* Mode Selector */}
      <div className="grid grid-cols-3 gap-1.5 bg-white p-1.5 rounded-2xl border-2 border-[#E6DFD2] shadow-[0_3px_0_#E5DEC9]">
        {(
          [
            { id: 'scan', label: 'Snap Scoresheet', icon: Camera },
            { id: 'quick', label: 'Quick Entry', icon: Edit3 },
            { id: 'frames', label: 'Frame by Frame', icon: Grid },
          ] as { id: EntryTab; label: string; icon: React.ComponentType<{ className?: string }> }[]
        ).map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setEntryTab(tab.id)}
              className={`flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl text-xs font-bold cursor-pointer transition ${
                entryTab === tab.id
                  ? 'bg-teal-500 text-white shadow-xs'
                  : 'text-[#5A6478] hover:text-[#1E2433] hover:bg-[#FAF6EE]'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {entryTab === 'scan' && (
        <ScoresheetScanner
          expectedPlayerName={currentUser?.display_name}
          onApplyScan={async (payload) => {
            const analysis = analyzeFrames(payload.frames);
            setScratchScore(payload.scratchScore);
            setStrikes(payload.strikes);
            setSpares(payload.spares);
            setOpens(payload.opens);
            setMaxStrikeStreak(analysis.maxStrikeStreak);
            setIsCleanGame(analysis.isCleanGame);
            setFrames(payload.frames);
            if (payload.alleyName) setAlleyName(payload.alleyName);
            setOcrParsed(true);
            if (payload.imageFile) {
              const url = await uploadMediaFile('scoresheets', payload.imageFile);
              setPhotoUrl(url);
            } else if (payload.imageDataUrl) {
              setPhotoUrl(payload.imageDataUrl);
            }
            setEntryTab('frames');
          }}
        />
      )}

      {entryTab === 'frames' && (
        <div className="alley-card p-4 space-y-2.5">
          <div className="text-xs text-[#5A6478] font-medium">
            Tap any frame below and punch in your rolls — we’ll auto-detect streaks (Turkey, Hambone) and Clean Games.
          </div>
          <ScorecardGrid frames={frames} editable onChange={handleFramesChange} />
        </div>
      )}

      {/* Main Submission Form */}
      <form onSubmit={handleSubmit} className="alley-card p-5 space-y-4">
        {/* Game Context */}
        <div>
          <label className="block text-xs font-bold text-[#5A6478] mb-1.5">What kind of game?</label>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: 'practice', label: 'Practice (Casual)' },
                { id: 'tournament', label: 'League / Tourn' },
                { id: 'challenge', label: 'Competitive Match' },
              ] as { id: GameType; label: string }[]
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setGameType(t.id)}
                className={`py-2 px-3 rounded-2xl text-xs font-bold border-2 cursor-pointer transition ${
                  gameType === t.id
                    ? 'bg-teal-50 text-teal-800 border-teal-400'
                    : 'bg-[#FAF6EE] text-[#5A6478] border-[#E6DFD2] hover:text-[#1E2433]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className="mt-2 text-[11px] font-semibold flex items-center gap-1.5">
            {gameType === 'practice' ? (
              <span className="text-sky-700 flex items-center gap-1">
                <Sparkles className="h-3.5 w-3.5" />
                Practice games track your personal form only — excluded from Official Handicap & Stats.
              </span>
            ) : (
              <span className="text-teal-700 flex items-center gap-1">
                <ShieldCheck className="h-3.5 w-3.5" />
                Official game — counts toward your Official Average & Handicap once verified!
              </span>
            )}
          </div>
        </div>

        {gameType === 'tournament' && (
          <div className="p-3.5 rounded-2xl bg-teal-50/70 border-2 border-teal-200 space-y-3">
            <div>
              <label className="block text-xs font-bold text-teal-900 mb-1">
                Which League / Tournament Matchup?
              </label>
              <select
                value={matchId}
                onChange={(e) => setMatchId(e.target.value)}
                className="w-full px-3.5 py-2 rounded-2xl bg-white border-2 border-teal-200 text-sm font-semibold text-[#1E2433] focus:outline-none focus:border-teal-500"
              >
                <option value="">-- Open Shootout / Unlinked --</option>
                {myOpenMatches.map((m) => (
                  <option key={m.id} value={m.id}>
                    Rd {m.round_number}: {getTeamName(m.home_team_id)} vs {getTeamName(m.away_team_id)}
                  </option>
                ))}
              </select>
            </div>

            {matchId && (
              <label className="flex items-center gap-2 text-xs font-semibold text-teal-900 cursor-pointer">
                <input
                  type="checkbox"
                  checked={markMatchCompleted}
                  onChange={(e) => setMarkMatchCompleted(e.target.checked)}
                  className="accent-teal-600"
                />
                Submit match finished & request opponent’s 1-tap score confirmation
              </label>
            )}
          </div>
        )}

        {gameType === 'challenge' && (
          <div>
            <label className="block text-xs font-bold text-[#5A6478] mb-1">
              Linked Competitive Invite (optional)
            </label>
            <select
              value={challengeId}
              onChange={(e) => setChallengeId(e.target.value)}
              className="w-full px-3.5 py-2 rounded-2xl bg-[#FAF6EE] border-2 border-[#E6DFD2] text-sm font-semibold text-[#1E2433]"
            >
              <option value="">-- Standalone Official Match --</option>
              {activeChallenges.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.format} at {c.alley_name} ({c.games_count} games)
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="block text-xs font-bold text-[#5A6478]">Final Pin Count</label>
            <span className={`px-3 py-0.5 rounded-full text-xs font-bold border ${hype.badgeClass}`}>
              {hype.label}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-[#5A6478] mb-1">
                Scratch Score
              </label>
              <input
                type="number"
                min={0}
                max={300}
                required
                value={scratchScore}
                onChange={(e) => setScratchScore(Number(e.target.value))}
                className="w-full px-3.5 py-2 rounded-2xl bg-[#FAF6EE] border-2 border-[#E6DFD2] text-xl font-display font-bold text-teal-700 tabular-nums focus:outline-none focus:bg-white focus:border-teal-500"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#5A6478] mb-1">
                Strikes (X)
              </label>
              <input
                type="number"
                min={0}
                max={12}
                value={strikes}
                onChange={(e) => setStrikes(Number(e.target.value))}
                className="w-full px-3.5 py-2 rounded-2xl bg-[#FAF6EE] border-2 border-[#E6DFD2] text-sm font-bold text-[#1E2433] tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#5A6478] mb-1">Spares (/)</label>
              <input
                type="number"
                min={0}
                max={11}
                value={spares}
                onChange={(e) => setSpares(Number(e.target.value))}
                className="w-full px-3.5 py-2 rounded-2xl bg-[#FAF6EE] border-2 border-[#E6DFD2] text-sm font-bold text-[#1E2433] tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#5A6478] mb-1">Opens</label>
              <input
                type="number"
                min={0}
                max={10}
                value={opens}
                onChange={(e) => setOpens(Number(e.target.value))}
                className="w-full px-3.5 py-2 rounded-2xl bg-[#FAF6EE] border-2 border-[#E6DFD2] text-sm font-bold text-[#1E2433] tabular-nums"
              />
            </div>
          </div>
        </div>

        {/* Splits Converted & Streak Quick Chips */}
        <div className="p-3.5 rounded-2xl bg-[#FAF6EE] border-2 border-[#E6DFD2] space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-xs font-bold text-[#1E2433]">Splits Converted ✂️</div>
              <div className="text-[11px] text-[#5A6478]">
                Track tough split pickups for league bonus points & Split Sniper badge.
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSplitsConverted((v) => Math.max(0, v - 1))}
                className="h-8 w-8 rounded-xl bg-white border-2 border-[#E6DFD2] flex items-center justify-center cursor-pointer"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <span className="font-display font-bold text-base w-6 text-center tabular-nums">
                {splitsConverted}
              </span>
              <button
                type="button"
                onClick={() => setSplitsConverted((v) => v + 1)}
                className="h-8 w-8 rounded-xl bg-white border-2 border-[#E6DFD2] flex items-center justify-center cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-[#E6DFD2]">
            <span className="text-[11px] font-bold text-[#5A6478]">Quick Highlights:</span>
            {[
              { label: '🦃 Turkey (3X)', streak: 3 },
              { label: '🍖 Hambone (4X)', streak: 4 },
              { label: '🖐️ 5-Bagger (5X)', streak: 5 },
            ].map((chip) => (
              <button
                key={chip.streak}
                type="button"
                onClick={() =>
                  setMaxStrikeStreak((prev) => (prev === chip.streak ? 0 : chip.streak))
                }
                className={`px-2.5 py-1 rounded-full text-[11px] font-bold border cursor-pointer ${
                  maxStrikeStreak >= chip.streak
                    ? 'bg-teal-500 border-teal-600 text-white'
                    : 'bg-white border-[#E6DFD2] text-[#5A6478]'
                }`}
              >
                {chip.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setIsCleanGame((v) => !v)}
              className={`px-2.5 py-1 rounded-full text-[11px] font-bold border cursor-pointer ${
                isCleanGame
                  ? 'bg-emerald-500 border-emerald-600 text-white'
                  : 'bg-white border-[#E6DFD2] text-[#5A6478]'
              }`}
            >
              ✨ Clean Game
            </button>
          </div>
        </div>

        {gameType === 'tournament' &&
          playerStats &&
          (playerStats.handicapStatus === 'establishing' || playerStats.handicapStatus === 'expired') && (
            <div className="p-3 rounded-2xl bg-amber-50 border-2 border-amber-200 text-xs font-semibold text-amber-900">
              {playerStats.handicapStatus === 'expired'
                ? 'Handicap reset after 3+ months without rated play — 0 handicap applies until you complete 3 competitive 3-game matches.'
                : `Establishing handicap (${playerStats.ratedMatchesInCycle}/3 rated matches completed) — 0 handicap applies until ${playerStats.matchesNeededForHandicap} more competitive match${playerStats.matchesNeededForHandicap === 1 ? '' : 'es'} are completed.`}
            </div>
          )}

        {(handicapPreview > 0 || bonusPreview.length > 0) && gameType === 'tournament' && (
          <div className="p-3 rounded-2xl bg-indigo-50 border-2 border-indigo-200 text-xs font-semibold text-indigo-900 space-y-1 tabular-nums">
            {handicapPreview > 0 && (
              <div>
                Season Handicap Bonus: <strong>+{handicapPreview}</strong> pins → Total Score:{' '}
                <strong>{scratchScore + handicapPreview}</strong>
              </div>
            )}
            {bonusPreview.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                <span>Detected Bonus Points:</span>
                {bonusPreview.map((b) => (
                  <span
                    key={b.rule_id}
                    className="px-2 py-0.5 rounded-full bg-white border border-indigo-200 text-[11px] font-bold"
                  >
                    {b.label} (+{b.points})
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-bold text-[#5A6478] mb-1">Game # in Series</label>
            <input
              type="number"
              min={1}
              max={10}
              value={gameNumber}
              onChange={(e) => setGameNumber(Number(e.target.value))}
              className="w-full px-3.5 py-2 rounded-2xl bg-[#FAF6EE] border-2 border-[#E6DFD2] text-sm font-semibold text-[#1E2433]"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[#5A6478] mb-1">Alley</label>
            <input
              type="text"
              value={alleyName}
              onChange={(e) => setAlleyName(e.target.value)}
              className="w-full px-3.5 py-2 rounded-2xl bg-[#FAF6EE] border-2 border-[#E6DFD2] text-sm font-semibold text-[#1E2433]"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[#5A6478] mb-1">Date & Time</label>
            <input
              type="datetime-local"
              value={playedAt}
              onChange={(e) => setPlayedAt(e.target.value)}
              className="w-full px-3.5 py-2 rounded-2xl bg-[#FAF6EE] border-2 border-[#E6DFD2] text-sm font-semibold text-[#1E2433]"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-[#5A6478] mb-1">
            Attach Scoresheet / Alley Photo
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-[#FAF6EE] border-2 border-[#E6DFD2] hover:border-teal-400 text-xs font-bold text-[#1E2433] cursor-pointer">
              <Upload className="h-3.5 w-3.5 text-teal-600" />
              {photoUrl ? 'Swap Photo' : 'Add Photo'}
              <input
                type="file"
                accept="image/*"
                onChange={handlePhotoUpload}
                className="hidden"
              />
            </label>
            {photoUrl && (
              <span className="text-xs font-bold text-emerald-700">Photo attached ✓</span>
            )}
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-[#5A6478] mb-1">
            Notes (ball used, oily lanes, clutch spare…)
          </label>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g. Switched to Phaze II in Game 3 and struck out!"
            className="w-full px-3.5 py-2 rounded-2xl bg-[#FAF6EE] border-2 border-[#E6DFD2] text-sm text-[#1E2433]"
          />
        </div>

        <label className="flex items-center gap-2 text-xs font-bold text-[#5A6478] cursor-pointer">
          <input
            type="checkbox"
            checked={shareToFeed}
            onChange={(e) => setShareToFeed(e.target.checked)}
            className="accent-teal-600"
          />
          Brag a little — post this score to the Alley Feed!
        </label>

        <button
          type="submit"
          disabled={saving}
          className="w-full py-3 rounded-2xl alley-btn-primary font-display font-bold text-sm cursor-pointer disabled:opacity-60"
        >
          {saving ? 'Saving Score…' : 'Lock In Game 🎳'}
        </button>
      </form>
    </div>
  );
};
