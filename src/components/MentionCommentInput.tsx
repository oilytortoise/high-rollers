import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AtSign } from 'lucide-react';
import { Avatar } from './Avatar';
import {
  filterMentionCandidates,
  findActiveMentionQuery,
  insertMention,
} from '@/lib/mentions';
import type { Profile } from '@/types/database';

interface MentionCommentInputProps {
  value: string;
  onChange: (value: string) => void;
  profiles: Profile[];
  currentUserId?: string;
  placeholder?: string;
  inputRef?: React.RefObject<HTMLInputElement | null>;
}

export const MentionCommentInput: React.FC<MentionCommentInputProps> = ({
  value,
  onChange,
  profiles,
  currentUserId,
  placeholder = 'Drop a comment… type @ to tag someone',
  inputRef: externalRef,
}) => {
  const internalRef = useRef<HTMLInputElement | null>(null);
  const inputRef = externalRef ?? internalRef;

  const [cursorPos, setCursorPos] = useState<number>(value.length);
  const [isFocused, setIsFocused] = useState(false);
  const [dismissedAt, setDismissedAt] = useState<number | null>(null);
  const [selectedIndex, setSelectedIndex] = useState(0);

  const activeQuery = useMemo(() => {
    if (!isFocused) return null;
    const found = findActiveMentionQuery(value, cursorPos);
    if (!found) return null;
    if (dismissedAt === found.start) return null;
    return found;
  }, [isFocused, value, cursorPos, dismissedAt]);

  const candidates = useMemo(() => {
    if (!activeQuery) return [];
    return filterMentionCandidates(profiles, activeQuery.query, currentUserId, 6);
  }, [activeQuery, profiles, currentUserId]);

  const showMenu = Boolean(activeQuery && candidates.length > 0);

  useEffect(() => {
    setSelectedIndex(0);
  }, [activeQuery?.query, activeQuery?.start]);

  const selectCandidate = (profile: Profile) => {
    if (!activeQuery) return;
    const next = insertMention(value, activeQuery, profile);
    onChange(next.text);
    setCursorPos(next.cursorPos);
    setDismissedAt(null);
    requestAnimationFrame(() => {
      const el = inputRef.current;
      if (el) {
        el.focus();
        el.setSelectionRange(next.cursorPos, next.cursorPos);
      }
    });
  };

  const handleInsertAtTrigger = () => {
    const el = inputRef.current;
    const pos = el?.selectionStart ?? value.length;
    const before = value.slice(0, pos);
    const after = value.slice(pos);
    const needsLeadingSpace = before.length > 0 && !/[\s([{"']$/.test(before);
    const inserted = needsLeadingSpace ? ' @' : '@';
    const nextText = `${before}${inserted}${after}`;
    const nextPos = pos + inserted.length;
    onChange(nextText);
    setCursorPos(nextPos);
    setIsFocused(true);
    setDismissedAt(null);
    requestAnimationFrame(() => {
      if (el) {
        el.focus();
        el.setSelectionRange(nextPos, nextPos);
      }
    });
  };

  const syncCursor = () => {
    const pos = inputRef.current?.selectionStart ?? value.length;
    setCursorPos(pos);
  };

  return (
    <div className="relative flex-1 min-w-0">
      {showMenu && (
        <div
          role="listbox"
          aria-label="Tag a club member"
          className="absolute left-0 right-0 bottom-full mb-1.5 z-30 rounded-2xl bg-white border-2 border-[#E6DFD2] shadow-lg overflow-hidden py-1"
        >
          <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-[#7D8799] border-b border-[#EFE7DA]">
            Tag a bowler
          </div>
          <div className="max-h-48 overflow-y-auto">
            {candidates.map((profile, idx) => {
              const active = idx === selectedIndex;
              return (
                <button
                  key={profile.id}
                  type="button"
                  role="option"
                  aria-selected={active}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    selectCandidate(profile);
                  }}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  className={`w-full px-3 py-2 flex items-center gap-2.5 text-left text-xs transition cursor-pointer ${
                    active ? 'bg-teal-50 text-teal-900' : 'text-[#1E2433] hover:bg-[#FAF6EE]'
                  }`}
                >
                  <Avatar profile={profile} size="sm" />
                  <div className="min-w-0 flex-1">
                    <div className="font-bold truncate">{profile.display_name}</div>
                    {profile.nickname && (
                      <div className="text-[10px] text-[#5A6478] truncate">
                        “{profile.nickname}”
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="relative flex items-center">
        <input
          ref={inputRef}
          type="text"
          value={value}
          onChange={(e) => {
            onChange(e.target.value);
            setCursorPos(e.target.selectionStart ?? e.target.value.length);
            setDismissedAt(null);
          }}
          onFocus={() => {
            setIsFocused(true);
            syncCursor();
          }}
          onBlur={() => {
            setIsFocused(false);
          }}
          onClick={syncCursor}
          onKeyUp={syncCursor}
          onKeyDown={(e) => {
            if (!showMenu) return;
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setSelectedIndex((prev) => (prev + 1) % candidates.length);
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setSelectedIndex((prev) => (prev - 1 + candidates.length) % candidates.length);
            } else if (e.key === 'Enter' || e.key === 'Tab') {
              e.preventDefault();
              const chosen = candidates[selectedIndex] ?? candidates[0];
              if (chosen) selectCandidate(chosen);
            } else if (e.key === 'Escape') {
              e.preventDefault();
              if (activeQuery) setDismissedAt(activeQuery.start);
            }
          }}
          placeholder={placeholder}
          className="w-full pl-3 pr-8 py-1.5 rounded-xl bg-[#FAF6EE] border border-[#E6DFD2] text-xs text-[#1E2433] focus:outline-none focus:border-teal-500"
        />
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            handleInsertAtTrigger();
          }}
          title="Tag a bowler (@)"
          aria-label="Tag a bowler"
          className="absolute right-1.5 p-1 rounded-lg text-[#7D8799] hover:text-teal-700 hover:bg-teal-50 transition cursor-pointer"
        >
          <AtSign className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
};
