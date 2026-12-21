import type { Profile } from '@/types/database';

export interface ActiveMentionQuery {
  /** Index of the '@' character in the input string */
  start: number;
  /** Cursor index (end of the active query) */
  end: number;
  /** Text typed after '@' */
  query: string;
}

export type CommentSegment =
  | { type: 'text'; value: string }
  | { type: 'mention'; value: string; profile: Profile };

/**
 * Returns active profiles matching a mention query (by display_name, nickname, or email prefix).
 */
export function filterMentionCandidates(
  profiles: Profile[],
  query: string,
  excludeUserId?: string,
  limit = 6,
): Profile[] {
  const q = query.trim().toLowerCase();
  const active = profiles.filter(
    (p) => p.is_active !== false && (!excludeUserId || p.id !== excludeUserId),
  );

  if (!q) {
    return active.slice(0, limit);
  }

  const scored = active
    .map((p) => {
      const name = p.display_name.toLowerCase();
      const nick = (p.nickname ?? '').toLowerCase();
      const emailPrefix = (p.email ?? '').split('@')[0].toLowerCase();

      let rank = 99;
      if (name.startsWith(q)) rank = 0;
      else if (name.split(/\s+/).some((part) => part.startsWith(q))) rank = 1;
      else if (nick && nick.startsWith(q)) rank = 2;
      else if (name.includes(q)) rank = 3;
      else if (nick && nick.includes(q)) rank = 4;
      else if (emailPrefix && emailPrefix.startsWith(q)) rank = 5;

      return { profile: p, rank };
    })
    .filter((item) => item.rank < 99)
    .sort((a, b) => a.rank - b.rank || a.profile.display_name.localeCompare(b.profile.display_name));

  return scored.slice(0, limit).map((item) => item.profile);
}

/**
 * Detects if the caret is currently inside an `@mention` trigger.
 * Supports spaces in display names (e.g. `@Alex M`) as long as the query
 * is reasonably short and preceded by start-of-string or whitespace.
 */
export function findActiveMentionQuery(
  text: string,
  cursorPos: number,
): ActiveMentionQuery | null {
  const safeCursor = Math.max(0, Math.min(cursorPos, text.length));
  const beforeCursor = text.slice(0, safeCursor);

  // Find the nearest '@' before the cursor
  const atIndex = beforeCursor.lastIndexOf('@');
  if (atIndex === -1) return null;

  // '@' must be at start of string or preceded by whitespace or opening punctuation
  if (atIndex > 0) {
    const prevChar = beforeCursor[atIndex - 1];
    if (!/[\s([{"']/.test(prevChar)) return null;
  }

  const query = beforeCursor.slice(atIndex + 1);

  // Reject newlines, extra '@', or excessively long trailing text
  if (/[\n\r@]/.test(query) || query.length > 32) return null;

  // Reject if query starts with whitespace (user typed "@ " and moved on)
  if (/^\s/.test(query)) return null;

  // Reject if there are more than 2 spaces (likely finished typing regular words)
  if ((query.match(/\s/g) ?? []).length > 2) return null;

  return { start: atIndex, end: safeCursor, query };
}

/**
 * Replaces the active `@query` span with `@Display Name ` and returns the new text & caret position.
 */
export function insertMention(
  text: string,
  activeQuery: ActiveMentionQuery,
  profile: Profile,
): { text: string; cursorPos: number } {
  const before = text.slice(0, activeQuery.start);
  const after = text.slice(activeQuery.end);
  const inserted = `@${profile.display_name}`;
  const needsSpace = after.length === 0 || !/^\s/.test(after);
  const suffix = needsSpace ? ' ' : '';
  const nextText = `${before}${inserted}${suffix}${after}`;
  const cursorPos = before.length + inserted.length + suffix.length;
  return { text: nextText, cursorPos };
}

/**
 * Parses a comment string into plain text and matched `@Display Name` mention segments.
 * Matches longest display names first to avoid prefix collisions.
 */
export function parseCommentMentions(content: string, profiles: Profile[]): CommentSegment[] {
  if (!content || profiles.length === 0) {
    return content ? [{ type: 'text', value: content }] : [];
  }

  // Sort by display_name length descending so longer names match first
  const candidates = [...profiles]
    .filter((p) => p.display_name.trim().length > 0)
    .sort((a, b) => b.display_name.length - a.display_name.length);

  const segments: CommentSegment[] = [];
  let cursor = 0;
  let textStart = 0;

  while (cursor < content.length) {
    const atIndex = content.indexOf('@', cursor);
    if (atIndex === -1) break;

    const validLeadingBoundary =
      atIndex === 0 || !/[a-zA-Z0-9_]/.test(content[atIndex - 1]);

    let matched: Profile | null = null;
    if (validLeadingBoundary) {
      const restLower = content.slice(atIndex + 1).toLowerCase();
      for (const profile of candidates) {
        const nameLower = profile.display_name.toLowerCase();
        if (restLower.startsWith(nameLower)) {
          const afterIndex = atIndex + 1 + profile.display_name.length;
          const nextChar = content[afterIndex];
          const validTrailingBoundary =
            afterIndex === content.length || !/[a-zA-Z0-9_]/.test(nextChar);
          if (validTrailingBoundary) {
            matched = profile;
            break;
          }
        }
      }
    }

    if (matched) {
      if (atIndex > textStart) {
        segments.push({ type: 'text', value: content.slice(textStart, atIndex) });
      }
      const mentionEnd = atIndex + 1 + matched.display_name.length;
      segments.push({
        type: 'mention',
        value: content.slice(atIndex, mentionEnd),
        profile: matched,
      });
      cursor = mentionEnd;
      textStart = mentionEnd;
    } else {
      cursor = atIndex + 1;
    }
  }

  if (textStart < content.length) {
    segments.push({ type: 'text', value: content.slice(textStart) });
  }

  return segments;
}

/**
 * Extracts unique mentioned profiles from comment text (optionally excluding the author).
 */
export function extractMentionedProfiles(
  content: string,
  profiles: Profile[],
  excludeUserId?: string,
): Profile[] {
  const segments = parseCommentMentions(content, profiles);
  const seen = new Set<string>();
  const result: Profile[] = [];

  for (const seg of segments) {
    if (seg.type !== 'mention') continue;
    if (excludeUserId && seg.profile.id === excludeUserId) continue;
    if (seen.has(seg.profile.id)) continue;
    seen.add(seg.profile.id);
    result.push(seg.profile);
  }

  return result;
}
