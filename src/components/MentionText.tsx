import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { parseCommentMentions } from '@/lib/mentions';
import type { Profile } from '@/types/database';

interface MentionTextProps {
  content: string;
  profiles: Profile[];
  currentUserId?: string;
  className?: string;
}

export const MentionText: React.FC<MentionTextProps> = ({
  content,
  profiles,
  currentUserId,
  className = '',
}) => {
  const segments = useMemo(
    () => parseCommentMentions(content, profiles),
    [content, profiles],
  );

  return (
    <span className={className}>
      {segments.map((seg, idx) => {
        if (seg.type === 'text') {
          return <React.Fragment key={idx}>{seg.value}</React.Fragment>;
        }
        const isMe = Boolean(currentUserId && seg.profile.id === currentUserId);
        return (
          <Link
            key={`${seg.profile.id}-${idx}`}
            to={`/profile/${seg.profile.id}`}
            className={`inline-flex items-baseline font-bold rounded-md px-1 py-0.25 transition hover:underline ${
              isMe
                ? 'bg-amber-100 text-amber-900 ring-1 ring-amber-300/80'
                : 'bg-teal-50 text-teal-800 hover:bg-teal-100'
            }`}
            title={`View ${seg.profile.display_name}'s profile`}
          >
            {seg.value}
          </Link>
        );
      })}
    </span>
  );
};
