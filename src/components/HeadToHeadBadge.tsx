import React, { useMemo } from 'react';
import { Swords } from 'lucide-react';
import { useAppData } from '@/context/AppDataContext';
import { computeHeadToHead } from '@/lib/bowling';

interface HeadToHeadBadgeProps {
  opponentId: string;
  opponentName?: string;
  variant?: 'pill' | 'card';
}

export const HeadToHeadBadge: React.FC<HeadToHeadBadgeProps> = ({
  opponentId,
  opponentName,
  variant = 'pill',
}) => {
  const { state, currentUser, getProfile } = useAppData();

  const summary = useMemo(() => {
    if (!currentUser || !opponentId || currentUser.id === opponentId) return null;
    return computeHeadToHead(
      currentUser.id,
      opponentId,
      state.matches,
      state.challenges,
      state.seasonEntries,
    );
  }, [currentUser, opponentId, state.matches, state.challenges, state.seasonEntries]);

  if (!summary) return null;

  const oppLabel = opponentName ?? getProfile(opponentId)?.display_name ?? 'Opponent';

  if (variant === 'pill') {
    if (summary.totalMeetings === 0) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FAF6EE] border border-[#E6DFD2] text-[10px] font-bold text-[#5A6478]">
          <Swords className="h-3 w-3 text-teal-600" />
          First-ever clash!
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-teal-50 border border-teal-200 text-[10px] font-bold text-teal-800 tabular-nums">
        <Swords className="h-3 w-3" />
        H2H: {summary.wins}-{summary.losses}
        {summary.ties > 0 ? `-${summary.ties}` : ''} ({summary.avgPinMargin >= 0 ? '+' : ''}
        {summary.avgPinMargin} pins avg)
      </span>
    );
  }

  return (
    <div className="p-3.5 rounded-2xl bg-[#FAF6EE] border-2 border-[#E6DFD2] flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-2.5">
        <div className="h-9 w-9 rounded-xl bg-teal-100 border border-teal-200 flex items-center justify-center text-teal-700">
          <Swords className="h-4 w-4" />
        </div>
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#5A6478]">
            Head-to-Head vs {oppLabel}
          </div>
          {summary.totalMeetings === 0 ? (
            <div className="text-xs font-bold text-[#1E2433]">
              No completed official meetings yet — start the rivalry!
            </div>
          ) : (
            <div className="text-sm font-display font-bold text-[#1E2433] tabular-nums">
              {summary.wins}W – {summary.losses}L{summary.ties > 0 ? ` – ${summary.ties}T` : ''}{' '}
              <span className="text-xs font-semibold text-[#5A6478]">
                ({summary.avgPinMargin >= 0 ? '+' : ''}
                {summary.avgPinMargin} avg pin diff)
              </span>
            </div>
          )}
        </div>
      </div>
      {summary.lastPlayedAt && (
        <span className="text-[11px] font-semibold text-[#5A6478]">
          Last met {new Date(summary.lastPlayedAt).toLocaleDateString()}
        </span>
      )}
    </div>
  );
};
