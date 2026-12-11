import React, { useMemo, useState } from 'react';
import { CalendarClock, MapPin, X } from 'lucide-react';
import { useAppData } from '@/context/AppDataContext';
import type { BookingType, Match } from '@/types/database';

interface BookGameModalProps {
  open: boolean;
  onClose: () => void;
  defaultMatch?: Match | null;
}

export const BookGameModal: React.FC<BookGameModalProps> = ({ open, onClose, defaultMatch }) => {
  const { state, currentUser, bookGame } = useAppData();

  const defaultTime = useMemo(() => {
    const d = new Date();
    d.setHours(19, 30, 0, 0);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }, []);

  const defaultParticipants = useMemo(() => {
    if (!defaultMatch) return [];
    return state.seasonEntries
      .filter(
        (e) =>
          e.season_id === defaultMatch.season_id &&
          (e.team_id === defaultMatch.home_team_id || e.team_id === defaultMatch.away_team_id),
      )
      .map((e) => e.player_id)
      .filter((id) => id !== currentUser?.id);
  }, [defaultMatch, state.seasonEntries, currentUser?.id]);

  const homeTeam = defaultMatch
    ? state.teams.find((t) => t.id === defaultMatch.home_team_id)
    : null;
  const awayTeam = defaultMatch
    ? state.teams.find((t) => t.id === defaultMatch.away_team_id)
    : null;

  const [bookingType, setBookingType] = useState<BookingType>(
    defaultMatch ? 'tournament_match' : 'casual',
  );
  const [title, setTitle] = useState<string>(
    defaultMatch && homeTeam && awayTeam
      ? `Round ${defaultMatch.round_number}: ${homeTeam.name} vs ${awayTeam.name}`
      : 'Evening Bowling Session',
  );
  const [alleyName, setAlleyName] = useState<string>(
    defaultMatch?.alley_name || currentUser?.home_alley || 'Metro Lanes',
  );
  const [laneNumber, setLaneNumber] = useState<string>(defaultMatch?.lane_info || 'Lanes 7-8');
  const [scheduledAt, setScheduledAt] = useState<string>(defaultTime);
  const [selectedPlayers, setSelectedPlayers] = useState<string[]>(defaultParticipants);
  const [notes, setNotes] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;

  const togglePlayer = (id: string) => {
    setSelectedPlayers((prev) =>
      prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id],
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !alleyName.trim()) return;
    setSubmitting(true);
    try {
      await bookGame({
        title: title.trim(),
        booking_type: bookingType,
        match_id: bookingType === 'tournament_match' ? defaultMatch?.id ?? null : null,
        alley_name: alleyName.trim(),
        lane_number: laneNumber.trim() || undefined,
        scheduled_at: new Date(scheduledAt).toISOString(),
        participantIds: selectedPlayers,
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
            <CalendarClock className="h-5 w-5 text-teal-600" />
            <h2 className="font-display font-bold text-lg text-[#1E2433]">Book a Lane 🎳</h2>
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
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setBookingType('tournament_match')}
              className={`py-2 px-3 rounded-2xl text-xs font-bold border-2 cursor-pointer transition ${
                bookingType === 'tournament_match'
                  ? 'bg-teal-500 text-white border-teal-600 shadow-[0_2px_0_#0F766E]'
                  : 'bg-[#FAF6EE] text-[#5A6478] border-[#E6DFD2] hover:text-[#1E2433]'
              }`}
            >
              Tournament Match
            </button>
            <button
              type="button"
              onClick={() => setBookingType('casual')}
              className={`py-2 px-3 rounded-2xl text-xs font-bold border-2 cursor-pointer transition ${
                bookingType === 'casual'
                  ? 'bg-teal-500 text-white border-teal-600 shadow-[0_2px_0_#0F766E]'
                  : 'bg-[#FAF6EE] text-[#5A6478] border-[#E6DFD2] hover:text-[#1E2433]'
              }`}
            >
              Casual / Practice Hangout
            </button>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#5A6478] mb-1">Session Title</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3.5 py-2 rounded-2xl bg-[#FAF6EE] border-2 border-[#E6DFD2] text-sm text-[#1E2433] focus:outline-none focus:bg-white focus:border-teal-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-[#5A6478] mb-1">Bowling Alley</label>
              <div className="relative">
                <MapPin className="h-4 w-4 text-[#7D8799] absolute left-3 top-2.5" />
                <input
                  type="text"
                  required
                  value={alleyName}
                  onChange={(e) => setAlleyName(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 rounded-2xl bg-[#FAF6EE] border-2 border-[#E6DFD2] text-sm text-[#1E2433] focus:outline-none focus:bg-white focus:border-teal-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#5A6478] mb-1">Lane(s)</label>
              <input
                type="text"
                placeholder="e.g. Lanes 7-8"
                value={laneNumber}
                onChange={(e) => setLaneNumber(e.target.value)}
                className="w-full px-3.5 py-2 rounded-2xl bg-[#FAF6EE] border-2 border-[#E6DFD2] text-sm text-[#1E2433] focus:outline-none focus:bg-white focus:border-teal-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#5A6478] mb-1">Date & Start Time</label>
            <input
              type="datetime-local"
              required
              value={scheduledAt}
              onChange={(e) => setScheduledAt(e.target.value)}
              className="w-full px-3.5 py-2 rounded-2xl bg-[#FAF6EE] border-2 border-[#E6DFD2] text-sm text-[#1E2433] focus:outline-none focus:bg-white focus:border-teal-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#5A6478] mb-1.5">
              Invite Friends / Opponents ({selectedPlayers.length} selected)
            </label>
            <div className="flex flex-wrap gap-1.5">
              {state.profiles
                .filter((p) => p.id !== currentUser?.id)
                .map((p) => {
                  const active = selectedPlayers.includes(p.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => togglePlayer(p.id)}
                      className={`px-3 py-1 rounded-full text-xs font-bold border-2 transition cursor-pointer ${
                        active
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                          : 'bg-[#FAF6EE] text-[#5A6478] border-[#E6DFD2] hover:border-teal-300'
                      }`}
                    >
                      {active ? `✓ ${p.display_name}` : p.display_name}
                    </button>
                  );
                })}
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#5A6478] mb-1">Notes (optional)</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Warmup time, stakes, or snack plans…"
              className="w-full px-3.5 py-2 rounded-2xl bg-[#FAF6EE] border-2 border-[#E6DFD2] text-sm text-[#1E2433] focus:outline-none focus:bg-white focus:border-teal-500"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-2xl bg-[#FAF6EE] hover:bg-[#EFE7DA] border-2 border-[#E6DFD2] text-xs font-bold text-[#5A6478] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 rounded-2xl alley-btn-primary text-xs font-bold cursor-pointer disabled:opacity-60"
            >
              {submitting ? 'Booking…' : 'Lock In Lane'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
