import React from 'react';
import { Link } from 'react-router-dom';
import { Award, Flame, Trophy } from 'lucide-react';
import { useAppData } from '@/context/AppDataContext';
import { computeShootoutLeaderboard } from '@/lib/bowling';
import { AddToCalendarButton } from './AddToCalendarButton';
import type { Match, Season } from '@/types/database';

interface TournamentBracketViewProps {
  season: Season;
  matches: Match[];
  myTeamId?: string | null;
}

export const TournamentBracketView: React.FC<TournamentBracketViewProps> = ({
  season,
  matches,
  myTeamId,
}) => {
  const { state } = useAppData();
  const getTeamName = (id: string) => {
    if (id === 'BYE') return 'BYE';
    if (id === 'TBD') return 'TBD';
    return state.teams.find((t) => t.id === id)?.name ?? 'TBD';
  };

  const shootoutLeaderboard = computeShootoutLeaderboard(
    season,
    state.teams,
    state.seasonEntries,
    state.games,
  );

  // Group bracket matches by round
  const bracketRounds = Array.from(new Set(matches.map((m) => m.round_number))).sort((a, b) => a - b);

  if (season.tournament_format === 'shootout' || season.tournament_format === 'shootout_stepladder') {
    const stepladderMatches = matches
      .filter((m) => (m.bracket_round ?? '').toLowerCase().includes('stepladder'))
      .sort((a, b) => a.round_number - b.round_number);

    return (
      <div className="space-y-5">
        <div className="alley-card overflow-hidden">
          <div className="px-5 py-3.5 border-b-2 border-[#E6DFD2] flex flex-wrap items-center justify-between gap-2 bg-[#FAF6EE]">
            <div>
              <h3 className="font-display font-bold text-base text-[#1E2433] flex items-center gap-2">
                <Trophy className="h-4 w-4 text-teal-600" />
                Pinfall Shootout Leaderboard
              </h3>
              <p className="text-xs text-[#5A6478] font-medium">
                {season.games_per_match} official games total ({season.scoring_mode}) • Top 4 advance to Stepladder Finals
              </p>
            </div>
            <Link
              to="/log"
              className="px-3.5 py-1.5 rounded-xl alley-btn-primary text-xs font-bold"
            >
              Log Shootout Game
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b-2 border-[#E6DFD2] text-[#5A6478] uppercase text-[10px]">
                  <th className="py-2.5 px-4">Seed</th>
                  <th className="py-2.5 px-4">Bowler / Team</th>
                  <th className="py-2.5 px-4 text-center">Games</th>
                  <th className="py-2.5 px-4 text-right">Scratch</th>
                  <th className="py-2.5 px-4 text-right">Hcp</th>
                  <th className="py-2.5 px-4 text-right">Total Pins</th>
                  <th className="py-2.5 px-4 text-right">High</th>
                </tr>
              </thead>
              <tbody>
                {shootoutLeaderboard.map((row) => {
                  const isMine = row.team.id === myTeamId;
                  const topCut = row.rank <= 4;
                  return (
                    <tr
                      key={row.team.id}
                      className={`border-b border-[#F0EAE0] ${
                        isMine ? 'bg-teal-50/70' : topCut ? 'bg-emerald-50/30' : ''
                      }`}
                    >
                      <td className="py-2.5 px-4 font-display font-bold text-[#1E2433]">
                        #{row.rank}{' '}
                        {topCut && (
                          <span className="ml-1 px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[9px]">
                            TOP 4
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 font-bold text-[#1E2433]">{row.team.name}</td>
                      <td className="py-2.5 px-4 text-center tabular-nums font-semibold">
                        {row.gamesPlayed} / {season.games_per_match}
                      </td>
                      <td className="py-2.5 px-4 text-right tabular-nums">{row.scratchTotal}</td>
                      <td className="py-2.5 px-4 text-right tabular-nums text-teal-700">
                        +{row.handicapTotal}
                      </td>
                      <td className="py-2.5 px-4 text-right tabular-nums font-display font-bold text-[#1E2433]">
                        {row.totalPins}
                      </td>
                      <td className="py-2.5 px-4 text-right tabular-nums font-semibold">
                        {row.highGame}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {season.tournament_format === 'shootout_stepladder' && (
          <div className="alley-card p-5 space-y-3">
            <h3 className="font-display font-bold text-base text-[#1E2433] flex items-center gap-2">
              <Award className="h-4 w-4 text-rose-500" />
              TV-Style Stepladder Finals
            </h3>
            {stepladderMatches.length === 0 ? (
              <p className="text-xs text-[#5A6478] font-medium">
                Once Shootout qualifying wraps up, the Commissioner will generate the Top-4 Stepladder bracket (#4 vs #3 → #2 → #1).
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {stepladderMatches.map((m) => (
                  <div
                    key={m.id}
                    className={`p-3.5 rounded-2xl border-2 space-y-2 ${
                      m.is_hyped ? 'bg-rose-50/70 border-rose-200' : 'bg-[#FAF6EE] border-[#E6DFD2]'
                    }`}
                  >
                    <div className="text-[10px] font-bold uppercase text-teal-700">
                      {m.bracket_round}
                    </div>
                    <div className="text-xs font-bold text-[#1E2433] flex justify-between">
                      <span>{getTeamName(m.home_team_id)}</span>
                      <span className="tabular-nums">{m.home_total_pins || '—'}</span>
                    </div>
                    <div className="text-xs font-bold text-[#1E2433] flex justify-between">
                      <span>{getTeamName(m.away_team_id)}</span>
                      <span className="tabular-nums">{m.away_total_pins || '—'}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="alley-card p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-display font-bold text-base text-[#1E2433] flex items-center gap-2">
            <Trophy className="h-4 w-4 text-teal-600" />
            Knockout Bracket Draw
          </h3>
          <p className="text-xs text-[#5A6478] font-medium">
            Winners advance automatically to the next round once scores are confirmed.
          </p>
        </div>
      </div>

      {bracketRounds.length === 0 ? (
        <div className="p-6 text-center text-xs text-[#5A6478] bg-[#FAF6EE] rounded-2xl">
          Bracket has not been generated yet. Commissioner can generate it from the Commish Desk.
        </div>
      ) : (
        <div className="overflow-x-auto pb-2">
          <div className="flex gap-5 min-w-[680px]">
            {bracketRounds.map((roundNum) => {
              const roundMatches = matches
                .filter((m) => m.round_number === roundNum)
                .sort((a, b) => (a.bracket_slot ?? 0) - (b.bracket_slot ?? 0));
              const roundTitle = roundMatches[0]?.bracket_round || `Round ${roundNum}`;

              return (
                <div key={roundNum} className="flex-1 min-w-[215px] space-y-3">
                  <div className="px-3 py-1.5 rounded-xl bg-[#133C47] text-white text-xs font-display font-bold text-center">
                    {roundTitle}
                  </div>
                  <div className="space-y-3">
                    {roundMatches.map((m) => {
                      const isMine = m.home_team_id === myTeamId || m.away_team_id === myTeamId;
                      return (
                        <div
                          key={m.id}
                          className={`p-3 rounded-2xl border-2 space-y-2 ${
                            m.is_hyped
                              ? 'bg-rose-50/70 border-rose-300'
                              : isMine
                                ? 'bg-teal-50/70 border-teal-300'
                                : 'bg-[#FAF6EE] border-[#E6DFD2]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-[10px] font-bold uppercase text-[#5A6478]">
                              {m.is_hyped ? (
                                <span className="text-rose-600 inline-flex items-center gap-0.5">
                                  <Flame className="h-3 w-3" /> Featured
                                </span>
                              ) : (
                                `Match ${m.bracket_slot ?? ''}`
                              )}
                            </span>
                            <span className="text-[10px] font-bold capitalize text-teal-700">
                              {m.status}
                            </span>
                          </div>

                          <div
                            className={`flex items-center justify-between text-xs px-2 py-1 rounded-lg ${
                              m.winner_team_id === m.home_team_id
                                ? 'bg-emerald-100 font-bold text-emerald-900'
                                : 'bg-white font-semibold text-[#1E2433]'
                            }`}
                          >
                            <span className="truncate">{getTeamName(m.home_team_id)}</span>
                            <span className="tabular-nums ml-2">{m.home_total_pins || '—'}</span>
                          </div>

                          <div
                            className={`flex items-center justify-between text-xs px-2 py-1 rounded-lg ${
                              m.winner_team_id === m.away_team_id
                                ? 'bg-emerald-100 font-bold text-emerald-900'
                                : 'bg-white font-semibold text-[#1E2433]'
                            }`}
                          >
                            <span className="truncate">{getTeamName(m.away_team_id)}</span>
                            <span className="tabular-nums ml-2">{m.away_total_pins || '—'}</span>
                          </div>

                          {m.status === 'booked' && m.scheduled_at && isMine && (
                            <AddToCalendarButton
                              compact
                              entityType="match"
                              entityId={m.id}
                              title={`${season.name} ${roundTitle}: ${getTeamName(m.home_team_id)} vs ${getTeamName(m.away_team_id)}`}
                              location={m.alley_name || 'Metro Lanes'}
                              startsAtIso={m.scheduled_at}
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
