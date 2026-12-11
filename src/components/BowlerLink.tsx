import React from 'react';
import { Link } from 'react-router-dom';
import { Avatar } from './Avatar';
import type { Profile } from '@/types/database';

interface BowlerLinkProps {
  profile?: Profile | null;
  playerId?: string;
  showAvatar?: boolean;
  avatarSize?: 'sm' | 'md' | 'lg';
  subtitle?: string;
  className?: string;
}

export const BowlerLink: React.FC<BowlerLinkProps> = ({
  profile,
  playerId,
  showAvatar = true,
  avatarSize = 'sm',
  subtitle,
  className = '',
}) => {
  const id = profile?.id ?? playerId;
  const label = profile?.display_name ?? 'Club Bowler';

  if (!id) {
    return (
      <span className={`inline-flex items-center gap-2 ${className}`}>
        {showAvatar && <Avatar profile={profile} size={avatarSize} />}
        <span className="font-bold text-[#1E2433]">{label}</span>
      </span>
    );
  }

  return (
    <Link
      to={`/profile/${id}`}
      className={`inline-flex items-center gap-2 group hover:opacity-90 transition ${className}`}
    >
      {showAvatar && <Avatar profile={profile} size={avatarSize} />}
      <span className="min-w-0">
        <span className="font-bold text-[#1E2433] group-hover:text-teal-700 group-hover:underline truncate block">
          {label}
        </span>
        {subtitle && (
          <span className="text-[11px] font-medium text-[#5A6478] block truncate">{subtitle}</span>
        )}
      </span>
    </Link>
  );
};
