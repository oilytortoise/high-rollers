import React, { useMemo, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight, MapPin } from 'lucide-react';
import { useAppData } from '@/context/AppDataContext';
import { AddToCalendarButton } from './AddToCalendarButton';
import type { Match, Season } from '@/types/database';

interface LeagueCalendarViewProps {
  season: Season;
  matches: Match[];
  myTeamId?: string | null;
}

export const LeagueCalendarView: React.FC<LeagueCalendarViewProps> = ({
  season,
  matches,
  myTeamId,
}) => {
  const { state } = useAppData();
  const [monthCursor, setMonthCursor] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [selectedDay, setSelectedDay] = useState<string | null>(null);

  const getTeamName = (id: string) => state.teams.find((t) => t.id === id)?.name ?? 'TBD';

  const scheduledMatches = useMemo(
    () =>
      matches
        .filter((m) => Boolean(m.scheduled_at))
        .sort(
          (a, b) =>
            new Date(a.scheduled_at!).getTime() - new Date(b.scheduled_at!).getTime(),
        ),
    [matches],
  );

  const byDay = useMemo(() => {
    const map = new Map<string, Match[]>();
    for (const m of scheduledMatches) {
      const dayKey = m.scheduled_at!.slice(0, 10);
      const arr = map.get(dayKey) ?? [];
      arr.push(m);
      map.set(dayKey, arr);
    }
    return map;
  }, [scheduledMatches]);

  const year = monthCursor.getFullYear();
  const month = monthCursor.getMonth();
  const firstDow = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const cells: (number | null)[] = [
    ...Array(firstDow).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  const pad = (n: number) => String(n).padStart(2, '0');
  const dayKeyFor = (day: number) => `${year}-${pad(month + 1)}-${pad(day)}`;

  const visibleMatches = selectedDay
    ? byDay.get(selectedDay) ?? []
    : scheduledMatches.filter((m) => m.status !== 'completed').slice(0, 10);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      {/* Month Calendar Grid */}
      <div className="lg:col-span-7 alley-card p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="font-display font-bold text-base text-[#1E2433] flex items-center gap-2">
            <Calendar className="h-4 w-4 text-teal-600" />
            {monthCursor.toLocaleDateString([], { month: 'long', year: 'numeric' })}
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setMonthCursor(new Date(year, month - 1, 1))}
              className="p-1.5 rounded-xl bg-[#FAF6EE] border border-[#E6DFD2] hover:border-teal-400 cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4 text-[#1E2433]" />
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedDay(null);
                const now = new Date();
                setMonthCursor(new Date(now.getFullYear(), now.getMonth(), 1));
              }}
              className="px-2.5 py-1 rounded-xl bg-[#FAF6EE] border border-[#E6DFD2] text-[11px] font-bold text-[#5A6478] hover:text-[#1E2433] cursor-pointer"
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => setMonthCursor(new Date(year, month + 1, 1))}
              className="p-1.5 rounded-xl bg-[#FAF6EE] border border-[#E6DFD2] hover:border-teal-400 cursor-pointer"
            >
              <ChevronRight className="h-4 w-4 text-[#1E2433]" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-bold uppercase text-[#5A6478]">
          {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
            <div key={d} className="py-1">
              {d}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1">
          {cells.map((day, idx) => {
            if (!day) return <div key={`empty-${idx}`} className="h-14 rounded-xl bg-[#FAF6EE]/40" />;
            const key = dayKeyFor(day);
            const dayMatches = byDay.get(key) ?? [];
            const hasMine = dayMatches.some(
              (m) => m.home_team_id === myTeamId || m.away_team_id === myTeamId,
            );
            const isSelected = selectedDay === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setSelectedDay(isSelected ? null : key)}
                className={`h-14 rounded-xl border-2 p-1 flex flex-col items-start justify-between text-left transition cursor-pointer ${
                  isSelected
                    ? 'bg-teal-500 border-teal-600 text-white'
                    : hasMine
                      ? 'bg-teal-50 border-teal-300 text-[#1E2433]'
                      : dayMatches.length > 0
                        ? 'bg-white border-[#E6DFD2] hover:border-teal-400 text-[#1E2433]'
                        : 'bg-[#FAF6EE]/60 border-transparent text-[#7D8799] hover:border-[#E6DFD2]'
                }`}
              >
                <span className="text-[11px] font-bold">{day}</span>
                {dayMatches.length > 0 && (
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[9px] font-bold ${
                      isSelected
                        ? 'bg-white/25 text-white'
                        : hasMine
                          ? 'bg-teal-600 text-white'
                          : 'bg-[#FAF6EE] text-[#5A6478]'
                    }`}
                  >
                    {dayMatches.length} {dayMatches.length === 1 ? 'match' : 'matches'}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Agenda Sidebar */}
      <div className="lg:col-span-5 alley-card p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-display font-bold text-sm text-[#1E2433]">
            {selectedDay
              ? `Matches on ${new Date(`${selectedDay}T12:00:00`).toLocaleDateString([], { month: 'short', day: 'numeric' })}`
              : 'Upcoming League Schedule'}
          </h3>
          {selectedDay && (
            <button
              type="button"
              onClick={() => setSelectedDay(null)}
              className="text-[11px] font-bold text-teal-700 hover:underline cursor-pointer"
            >
              Show All Upcoming
            </button>
          )}
        </div>

        {visibleMatches.length === 0 ? (
          <div className="p-6 text-center text-xs text-[#5A6478] font-medium bg-[#FAF6EE] rounded-2xl">
            No scheduled matches for this selection.
          </div>
        ) : (
          <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
            {visibleMatches.map((m) => {
              const isMine = m.home_team_id === myTeamId || m.away_team_id === myTeamId;
              return (
                <div
                  key={m.id}
                  className={`p-3 rounded-2xl border-2 space-y-2 ${
                    isMine ? 'bg-teal-50/70 border-teal-200' : 'bg-[#FAF6EE] border-[#E6DFD2]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-teal-700">
                      Round {m.round_number} {isMine ? '• Your Match' : ''}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold capitalize ${
                        m.status === 'completed'
                          ? 'bg-emerald-100 text-emerald-800'
                          : m.status === 'booked'
                            ? 'bg-teal-100 text-teal-800'
                            : 'bg-white text-[#5A6478]'
                      }`}
                    >
                      {m.status}
                    </span>
                  </div>
                  <div className="text-xs font-display font-bold text-[#1E2433]">
                    {getTeamName(m.home_team_id)} vs {getTeamName(m.away_team_id)}
                  </div>
                  {m.scheduled_at && (
                    <div className="text-[11px] text-[#5A6478] font-medium flex flex-wrap items-center justify-between gap-2">
                      <span className="flex items-center gap-1">
                        <MapPin className="h-3 w-3 text-teal-600" />
                        {new Date(m.scheduled_at).toLocaleString([], {
                          weekday: 'short',
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}{' '}
                        • {m.alley_name || 'Metro Lanes'}
                      </span>
                      {m.status === 'booked' && isMine && (
                        <AddToCalendarButton
                          compact
                          entityType="match"
                          entityId={m.id}
                          title={`${season.name} R${m.round_number}: ${getTeamName(m.home_team_id)} vs ${getTeamName(m.away_team_id)}`}
                          location={m.alley_name || 'Metro Lanes'}
                          startsAtIso={m.scheduled_at}
                        />
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
