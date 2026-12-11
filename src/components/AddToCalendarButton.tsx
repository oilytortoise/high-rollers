import React, { useState } from 'react';
import { CalendarCheck, CalendarPlus, ChevronDown, Download, ExternalLink } from 'lucide-react';
import { useAppData } from '@/context/AppDataContext';
import {
  buildGoogleCalendarUrl,
  buildOutlookCalendarUrl,
  downloadIcsFile,
} from '@/lib/calendar';
import type { CalendarExport } from '@/types/database';

interface AddToCalendarButtonProps {
  entityType: CalendarExport['entity_type'];
  entityId: string;
  title: string;
  description?: string;
  location?: string;
  startsAtIso: string;
  durationMinutes?: number;
  compact?: boolean;
}

export const AddToCalendarButton: React.FC<AddToCalendarButtonProps> = ({
  entityType,
  entityId,
  title,
  description,
  location,
  startsAtIso,
  durationMinutes = 90,
  compact = false,
}) => {
  const { isCalendarAdded, markCalendarAdded } = useAppData();
  const [open, setOpen] = useState(false);
  const added = isCalendarAdded(entityType, entityId);

  const eventPayload = {
    title,
    description,
    location,
    startsAtIso,
    durationMinutes,
  };

  const handleGoogle = async () => {
    window.open(buildGoogleCalendarUrl(eventPayload), '_blank', 'noopener,noreferrer');
    await markCalendarAdded(entityType, entityId, 'google');
    setOpen(false);
  };

  const handleOutlook = async () => {
    window.open(buildOutlookCalendarUrl(eventPayload), '_blank', 'noopener,noreferrer');
    await markCalendarAdded(entityType, entityId, 'outlook');
    setOpen(false);
  };

  const handleIcs = async () => {
    const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32) || 'match';
    downloadIcsFile(eventPayload, `${slug}.ics`);
    await markCalendarAdded(entityType, entityId, 'ics');
    setOpen(false);
  };

  return (
    <div className="relative inline-block">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`inline-flex items-center gap-1.5 font-bold cursor-pointer transition border-2 ${
          compact ? 'px-2.5 py-1 rounded-xl text-[11px]' : 'px-3 py-1.5 rounded-2xl text-xs'
        } ${
          added
            ? 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
            : 'bg-teal-50 border-teal-200 text-teal-800 hover:bg-teal-100'
        }`}
      >
        {added ? (
          <CalendarCheck className="h-3.5 w-3.5 shrink-0" />
        ) : (
          <CalendarPlus className="h-3.5 w-3.5 shrink-0" />
        )}
        <span>{added ? 'Added to Calendar ✓' : 'Add to Calendar'}</span>
        <ChevronDown className="h-3 w-3 opacity-75" />
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <div className="absolute right-0 mt-1.5 w-52 rounded-2xl bg-white border-2 border-[#E6DFD2] shadow-xl z-40 overflow-hidden py-1">
            <button
              type="button"
              onClick={handleGoogle}
              className="w-full px-3.5 py-2 text-left text-xs font-bold text-[#1E2433] hover:bg-[#FAF6EE] flex items-center justify-between cursor-pointer"
            >
              <span>Google Calendar</span>
              <ExternalLink className="h-3.5 w-3.5 text-teal-600" />
            </button>
            <button
              type="button"
              onClick={handleOutlook}
              className="w-full px-3.5 py-2 text-left text-xs font-bold text-[#1E2433] hover:bg-[#FAF6EE] flex items-center justify-between cursor-pointer"
            >
              <span>Outlook Calendar</span>
              <ExternalLink className="h-3.5 w-3.5 text-sky-600" />
            </button>
            <button
              type="button"
              onClick={handleIcs}
              className="w-full px-3.5 py-2 text-left text-xs font-bold text-[#1E2433] hover:bg-[#FAF6EE] flex items-center justify-between cursor-pointer border-t border-[#F0EAE0]"
            >
              <span>Apple / .ics File</span>
              <Download className="h-3.5 w-3.5 text-[#5A6478]" />
            </button>
          </div>
        </>
      )}
    </div>
  );
};
