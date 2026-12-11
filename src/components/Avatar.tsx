import React from 'react';
import type { Profile } from '@/types/database';

const COLORS = [
  'bg-teal-100 text-teal-800 border-teal-300',
  'bg-rose-100 text-rose-800 border-rose-300',
  'bg-emerald-100 text-emerald-800 border-emerald-300',
  'bg-indigo-100 text-indigo-800 border-indigo-300',
  'bg-sky-100 text-sky-800 border-sky-300',
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return name.slice(0, 2).toUpperCase();
}

export const Avatar: React.FC<{
  profile?: Profile | null;
  name?: string;
  size?: 'sm' | 'md' | 'lg';
}> = ({ profile, name, size = 'md' }) => {
  const label = profile?.display_name || name || 'Bowler';
  const colorIdx =
    label.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0) % COLORS.length;
  const sizeClass =
    size === 'sm'
      ? 'h-7 w-7 text-[11px]'
      : size === 'lg'
        ? 'h-14 w-14 text-lg'
        : 'h-9 w-9 text-xs';

  if (profile?.avatar_url) {
    return (
      <img
        src={profile.avatar_url}
        alt={label}
        className={`${sizeClass} rounded-full object-cover border-2 border-[#E6DFD2] shadow-xs shrink-0`}
      />
    );
  }

  return (
    <div
      className={`${sizeClass} ${COLORS[colorIdx]} rounded-full border-2 flex items-center justify-center font-display font-bold shrink-0 shadow-xs`}
      title={label}
    >
      {getInitials(label)}
    </div>
  );
};
