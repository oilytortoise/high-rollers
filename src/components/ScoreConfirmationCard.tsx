import React from 'react';
import { AlertTriangle, CheckCircle2, Clock, Flag } from 'lucide-react';
import { useAppData } from '@/context/AppDataContext';
import type { Match } from '@/types/database';

interface ScoreConfirmationCardProps {
  match: Match;
  myTeamId?: string | null;
}

export const ScoreConfirmationCard: React.FC<ScoreConfirmationCardProps> = ({
  match,
  myTeamId,
}) => {
  const { state, currentUser, getProfile, confirmMatchScores, disputeMatchScores } = useAppData();

  if (match.score_status !== 'pending_confirmation' && match.score_status !== 'disputed') {
    return null;
  }

  const homeName = state.teams.find((t) => t.id === match.home_team_id)?.name ?? 'Home';
  const awayName = state.teams.find((t) => t.id === match.away_team_id)?.name ?? 'Away';
  const submitter = getProfile(match.submitted_by);

  const submitterTeamId = state.seasonEntries.find(
    (e) => e.season_id === match.season_id && e.player_id === match.submitted_by,
  )?.team_id;

  const isOpponent =
    Boolean(myTeamId) &&
    (myTeamId === match.home_team_id || myTeamId === match.away_team_id) &&
    submitterTeamId !== myTeamId;

  const isAdmin = currentUser?.role === 'admin';
  const canConfirm = isOpponent || isAdmin;

  if (match.score_status === 'disputed') {
    return (
      <div className="p-3.5 rounded-2xl bg-rose-50 border-2 border-rose-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
          <div>
            <div className="text-xs font-bold text-rose-800">
              Score Flagged for Admin Review
            </div>
            <div className="text-[11px] text-rose-700 font-medium">
              {homeName} ({match.home_total_pins}) vs {awayName} ({match.away_total_pins}) — awaiting Commissioner check.
            </div>
          </div>
        </div>
        {isAdmin && (
          <button
            type="button"
            onClick={() => confirmMatchScores(match.id)}
            className="px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold cursor-pointer"
          >
            Admin Approve & Lock
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="p-3.5 rounded-2xl bg-amber-50 border-2 border-amber-200 flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-start gap-2.5">
        <Clock className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
        <div>
          <div className="text-xs font-bold text-amber-900">
            Score Submitted — Awaiting Opponent Confirmation
          </div>
          <div className="text-xs text-amber-800 font-semibold mt-0.5 tabular-nums">
            {homeName}: <strong>{match.home_total_pins}</strong> pins vs {awayName}:{' '}
            <strong>{match.away_total_pins}</strong> pins
            {submitter ? ` • Submitted by ${submitter.display_name}` : ''}
          </div>
        </div>
      </div>

      {canConfirm ? (
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => confirmMatchScores(match.id)}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold cursor-pointer shadow-xs"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            Confirm Official Score
          </button>
          <button
            type="button"
            onClick={() => disputeMatchScores(match.id, 'Pins mismatch')}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white border-2 border-rose-200 hover:bg-rose-50 text-rose-600 text-xs font-bold cursor-pointer"
          >
            <Flag className="h-3.5 w-3.5" />
            Flag
          </button>
        </div>
      ) : (
        <span className="text-[11px] font-bold text-amber-700 bg-white px-2.5 py-1 rounded-full border border-amber-200">
          Waiting on opponent tap
        </span>
      )}
    </div>
  );
};
