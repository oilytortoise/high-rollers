import React, { useEffect, useState } from 'react';
import { ShieldCheck, Sparkles, Swords, X } from 'lucide-react';
import { useAppData } from '@/context/AppDataContext';
import { HeadToHeadBadge } from './HeadToHeadBadge';
import type { ChallengeMode } from '@/types/database';

interface InviteMatchModalProps {
  open: boolean;
  onClose: () => void;
  defaultMode?: ChallengeMode;
  defaultOpponentId?: string;
  defaultTitleNote?: string;
}

const STAKES_PRESETS = [
  'Loser buys lane nachos 🧀',
  'First round on loser 🍻',
  'Bragging rights 🏆',
  'Coffee shout ☕',
];

export const InviteMatchModal: React.FC<InviteMatchModalProps> = ({
  open,
  onClose,
  defaultMode = 'competitive',
  defaultOpponentId = '',
  defaultTitleNote = '',
}) => {
  const { state, currentUser, createChallenge } = useAppData();

  const [mode, setMode] = useState<ChallengeMode>(defaultMode);
  const [opponentId, setOpponentId] = useState<string>(defaultOpponentId);
  const [gamesCount, setGamesCount] = useState<number>(3);
  const [alleyName, setAlleyName] = useState<string>(currentUser?.home_alley || 'Metro Lanes');
  const [laneInfo, setLaneInfo] = useState<string>('');
  const [stakes, setStakes] = useState<string>('Bragging rights 🏆');
  const [notes, setNotes] = useState<string>(defaultTitleNote);
  const [proposedAt, setProposedAt] = useState<string>(() => {
    const d = new Date(Date.now() + 2 * 86400000);
    d.setHours(19, 0, 0, 0);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T19:00`;
  });
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setMode(defaultMode);
      setOpponentId(defaultOpponentId);
      setNotes(defaultTitleNote);
    }
  }, [open, defaultMode, defaultOpponentId, defaultTitleNote]);

  if (!open) return null;

  const opponents = state.profiles.filter(
    (p) => p.id !== currentUser?.id && p.is_active !== false,
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await createChallenge({
        opponent_id: opponentId || null,
        format: mode === 'practice' ? 'casual' : '1v1',
        challenge_mode: mode,
        games_count: mode === 'competitive' ? 3 : gamesCount,
        stakes: mode === 'competitive' ? stakes.trim() || undefined : notes.trim() || undefined,
        proposed_at: new Date(proposedAt).toISOString(),
        alley_name: alleyName.trim() || 'Metro Lanes',
        lane_info: laneInfo.trim() || undefined,
        notes: notes.trim() || undefined,
      });
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1E2433]/45 backdrop-blur-xs">
      <div className="w-full max-w-lg rounded-3xl bg-white border-2 border-[#E6DFD2] shadow-2xl overflow-hidden">
        <div className="pin-stripe-bar" />
        <div className="px-5 py-4 border-b-2 border-[#E6DFD2] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Swords className="h-5 w-5 text-teal-600" />
            <h2 className="font-display font-bold text-lg text-[#1E2433]">
              Invite to Bowl 🎳
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl hover:bg-[#FAF6EE] text-[#5A6478] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 max-h-[82vh] overflow-y-auto">
          {/* Practice vs Competitive Mode Toggle */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setMode('competitive')}
              className={`p-3 rounded-2xl text-left border-2 cursor-pointer transition ${
                mode === 'competitive'
                  ? 'bg-teal-50 border-teal-500 text-teal-900'
                  : 'bg-[#FAF6EE] border-[#E6DFD2] text-[#5A6478]'
              }`}
            >
              <div className="flex items-center gap-1.5 text-xs font-bold">
                <ShieldCheck className="h-4 w-4 text-teal-600" />
                Competitive Match
              </div>
              <div className="text-[11px] font-medium mt-0.5 opacity-85">
                Counts toward Handicap & Official Stats
              </div>
            </button>

            <button
              type="button"
              onClick={() => setMode('practice')}
              className={`p-3 rounded-2xl text-left border-2 cursor-pointer transition ${
                mode === 'practice'
                  ? 'bg-sky-50 border-sky-500 text-sky-900'
                  : 'bg-[#FAF6EE] border-[#E6DFD2] text-[#5A6478]'
              }`}
            >
              <div className="flex items-center gap-1.5 text-xs font-bold">
                <Sparkles className="h-4 w-4 text-sky-600" />
                Practice Session
              </div>
              <div className="text-[11px] font-medium mt-0.5 opacity-85">
                Casual drills & fun — excluded from handicap
              </div>
            </button>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#5A6478] mb-1">
              Who are you inviting?
            </label>
            <select
              value={opponentId}
              onChange={(e) => setOpponentId(e.target.value)}
              className="w-full px-3.5 py-2 rounded-2xl bg-[#FAF6EE] border-2 border-[#E6DFD2] text-sm font-semibold text-[#1E2433] focus:outline-none focus:border-teal-500"
            >
              <option value="">Open Club Invite (Anyone can accept)</option>
              {opponents.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.display_name} ({p.home_alley || 'Metro Lanes'})
                </option>
              ))}
            </select>
          </div>

          {opponentId && <HeadToHeadBadge opponentId={opponentId} variant="card" />}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-[#5A6478] mb-1">Proposed Date & Time</label>
              <input
                type="datetime-local"
                required
                value={proposedAt}
                onChange={(e) => setProposedAt(e.target.value)}
                className="w-full px-3.5 py-2 rounded-2xl bg-[#FAF6EE] border-2 border-[#E6DFD2] text-sm font-semibold text-[#1E2433] focus:outline-none focus:border-teal-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#5A6478] mb-1">Games</label>
              {mode === 'competitive' ? (
                <div className="w-full px-3.5 py-2 rounded-2xl bg-teal-50 border-2 border-teal-200 text-xs font-bold text-teal-900">
                  3 Games (Official rated standard)
                </div>
              ) : (
                <select
                  value={gamesCount}
                  onChange={(e) => setGamesCount(Number(e.target.value))}
                  className="w-full px-3.5 py-2 rounded-2xl bg-[#FAF6EE] border-2 border-[#E6DFD2] text-sm font-semibold text-[#1E2433] focus:outline-none focus:border-teal-500"
                >
                  {[1, 2, 3, 4, 5].map((n) => (
                    <option key={n} value={n}>
                      {n} {n === 1 ? 'Game' : 'Games'}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-[#5A6478] mb-1">Bowling Alley</label>
              <input
                type="text"
                required
                value={alleyName}
                onChange={(e) => setAlleyName(e.target.value)}
                className="w-full px-3.5 py-2 rounded-2xl bg-[#FAF6EE] border-2 border-[#E6DFD2] text-sm font-semibold text-[#1E2433] focus:outline-none focus:border-teal-500"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#5A6478] mb-1">Lanes (Optional)</label>
              <input
                type="text"
                value={laneInfo}
                onChange={(e) => setLaneInfo(e.target.value)}
                placeholder="e.g. Lanes 5-6"
                className="w-full px-3.5 py-2 rounded-2xl bg-[#FAF6EE] border-2 border-[#E6DFD2] text-sm font-semibold text-[#1E2433] focus:outline-none focus:border-teal-500"
              />
            </div>
          </div>

          {mode === 'competitive' ? (
            <div>
              <label className="block text-xs font-bold text-[#5A6478] mb-1">Friendly Stakes</label>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {STAKES_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setStakes(preset)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold border cursor-pointer ${
                      stakes === preset
                        ? 'bg-teal-50 border-teal-400 text-teal-800'
                        : 'bg-[#FAF6EE] border-[#E6DFD2] text-[#5A6478]'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
              <input
                type="text"
                value={stakes}
                onChange={(e) => setStakes(e.target.value)}
                className="w-full px-3.5 py-2 rounded-2xl bg-[#FAF6EE] border-2 border-[#E6DFD2] text-sm text-[#1E2433] focus:outline-none focus:border-teal-500"
              />
            </div>
          ) : (
            <div>
              <label className="block text-xs font-bold text-[#5A6478] mb-1">Practice Focus / Note</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Working on 10-pin spares & release"
                className="w-full px-3.5 py-2 rounded-2xl bg-[#FAF6EE] border-2 border-[#E6DFD2] text-sm text-[#1E2433] focus:outline-none focus:border-teal-500"
              />
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-2xl border-2 border-[#E6DFD2] text-xs font-bold text-[#5A6478] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 rounded-2xl alley-btn-primary text-xs font-bold cursor-pointer disabled:opacity-60"
            >
              {submitting
                ? 'Sending...'
                : mode === 'competitive'
                  ? 'Send Official Challenge'
                  : 'Send Practice Invite'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
