import React, { useMemo, useState } from 'react';
import { CalendarClock, Check, MapPin, RefreshCw, ThumbsDown, ThumbsUp, Users, X } from 'lucide-react';
import { useAppData } from '@/context/AppDataContext';
import { AddToCalendarButton } from './AddToCalendarButton';
import type { Match, Season } from '@/types/database';

interface MatchNegotiationPanelProps {
  match: Match;
  season: Season;
  myTeamId?: string | null;
}

export const MatchNegotiationPanel: React.FC<MatchNegotiationPanelProps> = ({
  match,
  season,
  myTeamId,
}) => {
  const {
    state,
    currentUser,
    getProfile,
    proposeMatchTime,
    voteMatchProposal,
    confirmMatchProposal,
    declineMatchProposal,
  } = useAppData();

  const [showProposeForm, setShowProposeForm] = useState(false);
  const [counterToId, setCounterToId] = useState<string | null>(null);
  const [proposedAt, setProposedAt] = useState(() => {
    const d = new Date(Date.now() + 2 * 86400000);
    d.setHours(19, 0, 0, 0);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T19:00`;
  });
  const [alleyName, setAlleyName] = useState(match.alley_name || currentUser?.home_alley || 'Metro Lanes');
  const [laneInfo, setLaneInfo] = useState(match.lane_info || 'Lanes 7-8');
  const [note, setNote] = useState('');

  const homeTeam = state.teams.find((t) => t.id === match.home_team_id);
  const awayTeam = state.teams.find((t) => t.id === match.away_team_id);

  const matchMembers = useMemo(() => {
    return state.seasonEntries
      .filter(
        (e) =>
          e.season_id === match.season_id &&
          (e.team_id === match.home_team_id || e.team_id === match.away_team_id),
      )
      .map((e) => e.player_id);
  }, [state.seasonEntries, match]);

  const proposals = useMemo(() => {
    return state.matchTimeProposals
      .filter((p) => p.match_id === match.id)
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  }, [state.matchTimeProposals, match.id]);

  const isParticipant = Boolean(
    currentUser &&
      (matchMembers.includes(currentUser.id) ||
        myTeamId === match.home_team_id ||
        myTeamId === match.away_team_id),
  );

  const isCaptain = Boolean(
    currentUser &&
      (homeTeam?.captain_id === currentUser.id || awayTeam?.captain_id === currentUser.id),
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await proposeMatchTime({
      matchId: match.id,
      proposedAt: new Date(proposedAt).toISOString(),
      alleyName,
      laneInfo,
      note,
      counterToId,
    });
    setShowProposeForm(false);
    setCounterToId(null);
    setNote('');
  };

  if (match.status === 'booked' && match.scheduled_at) {
    return (
      <div className="p-3.5 rounded-2xl bg-emerald-50/80 border-2 border-emerald-200 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
              Agreed Match Schedule
            </div>
            <div className="text-sm font-display font-bold text-[#1E2433] mt-0.5">
              {new Date(match.scheduled_at).toLocaleString([], {
                weekday: 'short',
                month: 'short',
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              })}
            </div>
            <div className="text-xs text-[#5A6478] font-semibold flex items-center gap-1 mt-0.5">
              <MapPin className="h-3.5 w-3.5 text-emerald-600" />
              {match.alley_name || 'Metro Lanes'}
              {match.lane_info ? ` • ${match.lane_info}` : ''}
            </div>
          </div>
          <AddToCalendarButton
            entityType="match"
            entityId={match.id}
            title={`${season.name} R${match.round_number}: ${homeTeam?.name ?? 'Home'} vs ${awayTeam?.name ?? 'Away'}`}
            location={`${match.alley_name ?? 'Metro Lanes'}${match.lane_info ? ` (${match.lane_info})` : ''}`}
            description={`High-Rollers ${season.name} Round ${match.round_number} match.`}
            startsAtIso={match.scheduled_at}
          />
        </div>
      </div>
    );
  }

  const activeProposals = proposals.filter((p) => p.status !== 'declined' && p.status !== 'countered');

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs font-bold text-[#5A6478] flex items-center gap-1.5">
          <CalendarClock className="h-4 w-4 text-teal-600" />
          {activeProposals.length > 0
            ? `${activeProposals.length} proposed time${activeProposals.length > 1 ? 's' : ''} — accept, vote, or counter-propose`
            : 'No date/time agreed yet — propose a slot for your opponent'}
        </div>
        {isParticipant && !showProposeForm && (
          <button
            type="button"
            onClick={() => {
              setCounterToId(null);
              setShowProposeForm(true);
            }}
            className="px-3 py-1.5 rounded-xl alley-btn-primary text-xs font-bold cursor-pointer"
          >
            + Propose Date & Time
          </button>
        )}
      </div>

      {activeProposals.map((prop) => {
        const proposer = getProfile(prop.proposed_by);
        const votes = state.matchTimeVotes.filter((v) => v.proposal_id === prop.id);
        const yesVotes = votes.filter((v) => v.vote === 'yes').length;
        const noVotes = votes.filter((v) => v.vote === 'no').length;
        const myVote = currentUser ? votes.find((v) => v.player_id === currentUser.id)?.vote : undefined;

        const homeVotedYes = state.seasonEntries.some(
          (e) =>
            e.season_id === match.season_id &&
            e.team_id === match.home_team_id &&
            votes.some((v) => v.player_id === e.player_id && v.vote === 'yes'),
        );
        const awayVotedYes = state.seasonEntries.some(
          (e) =>
            e.season_id === match.season_id &&
            e.team_id === match.away_team_id &&
            votes.some((v) => v.player_id === e.player_id && v.vote === 'yes'),
        );
        const bothTeamsReady = homeVotedYes && awayVotedYes;

        return (
          <div
            key={prop.id}
            className="p-3.5 rounded-2xl bg-[#FAF6EE] border-2 border-[#E6DFD2] space-y-2.5"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="text-sm font-display font-bold text-[#1E2433]">
                  {new Date(prop.proposed_at).toLocaleString([], {
                    weekday: 'short',
                    month: 'short',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </div>
                <div className="text-xs text-[#5A6478] font-semibold">
                  {prop.alley_name}
                  {prop.lane_info ? ` • ${prop.lane_info}` : ''} • Proposed by{' '}
                  <span className="text-[#1E2433] font-bold">{proposer?.display_name ?? 'Bowler'}</span>
                </div>
                {prop.note && (
                  <p className="text-xs text-[#5A6478] italic mt-1">“{prop.note}”</p>
                )}
              </div>

              <div className="flex items-center gap-1.5 text-[11px] font-bold">
                <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200 flex items-center gap-1">
                  <Users className="h-3 w-3" />
                  {yesVotes}/{Math.max(2, matchMembers.length)} Yes
                </span>
                {noVotes > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 border border-rose-200">
                    {noVotes} No
                  </span>
                )}
              </div>
            </div>

            {isParticipant && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {season.format === 'doubles' && (
                  <>
                    <button
                      type="button"
                      onClick={() => voteMatchProposal(prop.id, 'yes')}
                      className={`px-2.5 py-1 rounded-xl text-[11px] font-bold border-2 flex items-center gap-1 cursor-pointer ${
                        myVote === 'yes'
                          ? 'bg-emerald-500 border-emerald-600 text-white'
                          : 'bg-white border-[#E6DFD2] text-[#5A6478] hover:border-emerald-400'
                      }`}
                    >
                      <ThumbsUp className="h-3 w-3" /> Can Make It
                    </button>
                    <button
                      type="button"
                      onClick={() => voteMatchProposal(prop.id, 'no')}
                      className={`px-2.5 py-1 rounded-xl text-[11px] font-bold border-2 flex items-center gap-1 cursor-pointer ${
                        myVote === 'no'
                          ? 'bg-rose-500 border-rose-600 text-white'
                          : 'bg-white border-[#E6DFD2] text-[#5A6478] hover:border-rose-400'
                      }`}
                    >
                      <ThumbsDown className="h-3 w-3" /> Can’t
                    </button>
                  </>
                )}

                {(prop.proposed_by !== currentUser?.id || bothTeamsReady || isCaptain) && (
                  <button
                    type="button"
                    onClick={() => confirmMatchProposal(prop.id)}
                    className="px-3 py-1 rounded-xl bg-teal-500 hover:bg-teal-600 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer shadow-xs"
                  >
                    <Check className="h-3.5 w-3.5" />
                    {season.format === 'doubles'
                      ? bothTeamsReady
                        ? 'Lock Agreed Time'
                        : 'Captain Lock Time'
                      : 'Accept & Lock Time'}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setCounterToId(prop.id);
                    setAlleyName(prop.alley_name);
                    setLaneInfo(prop.lane_info || '');
                    setShowProposeForm(true);
                  }}
                  className="px-2.5 py-1 rounded-xl bg-white border-2 border-[#E6DFD2] hover:border-teal-400 text-[#1E2433] text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className="h-3 w-3" /> Counter-Propose
                </button>

                {prop.proposed_by !== currentUser?.id && (
                  <button
                    type="button"
                    onClick={() => declineMatchProposal(prop.id)}
                    className="px-2.5 py-1 rounded-xl bg-white border-2 border-rose-200 hover:bg-rose-50 text-rose-600 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <X className="h-3 w-3" /> Decline
                  </button>
                )}
              </div>
            )}
          </div>
        );
      })}

      {showProposeForm && (
        <form
          onSubmit={handleSubmit}
          className="p-4 rounded-2xl bg-white border-2 border-teal-300 space-y-3"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-display font-bold text-[#1E2433]">
              {counterToId ? 'Counter-Propose Match Time' : 'Propose Match Date & Location'}
            </span>
            <button
              type="button"
              onClick={() => {
                setShowProposeForm(false);
                setCounterToId(null);
              }}
              className="text-xs font-bold text-[#5A6478] hover:text-[#1E2433] cursor-pointer"
            >
              Cancel
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label className="block text-[11px] font-bold text-[#5A6478] mb-1">Date & Time</label>
              <input
                type="datetime-local"
                required
                value={proposedAt}
                onChange={(e) => setProposedAt(e.target.value)}
                className="w-full px-3 py-1.5 rounded-xl bg-[#FAF6EE] border-2 border-[#E6DFD2] text-xs font-semibold text-[#1E2433] focus:outline-none focus:border-teal-500"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#5A6478] mb-1">Alley</label>
              <input
                type="text"
                required
                value={alleyName}
                onChange={(e) => setAlleyName(e.target.value)}
                className="w-full px-3 py-1.5 rounded-xl bg-[#FAF6EE] border-2 border-[#E6DFD2] text-xs font-semibold text-[#1E2433] focus:outline-none focus:border-teal-500"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#5A6478] mb-1">Lanes (Optional)</label>
              <input
                type="text"
                value={laneInfo}
                onChange={(e) => setLaneInfo(e.target.value)}
                placeholder="Lanes 7-8"
                className="w-full px-3 py-1.5 rounded-xl bg-[#FAF6EE] border-2 border-[#E6DFD2] text-xs font-semibold text-[#1E2433] focus:outline-none focus:border-teal-500"
              />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Optional note (e.g. arrive 15m early for warmups)"
              className="flex-1 min-w-[200px] px-3 py-1.5 rounded-xl bg-[#FAF6EE] border-2 border-[#E6DFD2] text-xs font-semibold text-[#1E2433] focus:outline-none focus:border-teal-500"
            />
            <button
              type="submit"
              className="px-4 py-1.5 rounded-xl alley-btn-primary text-xs font-bold cursor-pointer"
            >
              Send Proposal
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
