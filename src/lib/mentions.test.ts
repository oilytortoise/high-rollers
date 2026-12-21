import { describe, expect, it } from 'vitest';
import {
  extractMentionedProfiles,
  filterMentionCandidates,
  findActiveMentionQuery,
  insertMention,
  parseCommentMentions,
} from './mentions';
import type { Profile } from '@/types/database';

const makeProfile = (id: string, display_name: string, nickname?: string, is_active = true): Profile => ({
  id,
  email: `${id}@example.com`,
  display_name,
  nickname,
  role: 'player',
  handedness: 'right',
  is_active,
  created_at: '2026-01-01T00:00:00Z',
});

const PROFILES: Profile[] = [
  makeProfile('u-alex', 'Alex Mercer', 'The Hook'),
  makeProfile('u-alex-short', 'Alex', 'Shorty'),
  makeProfile('u-sam', 'Sam Chen', 'Spare Sniper'),
  makeProfile('u-liam', 'Liam O’Connor', 'Southpaw'),
  makeProfile('u-inactive', 'Ghost Bowler', 'Retired', false),
];

describe('mentions utilities', () => {
  it('detects active @mention queries and ignores email addresses', () => {
    expect(findActiveMentionQuery('@al', 3)).toEqual({ start: 0, end: 3, query: 'al' });
    expect(findActiveMentionQuery('Nice game @Sam C', 16)).toEqual({
      start: 10,
      end: 16,
      query: 'Sam C',
    });
    expect(findActiveMentionQuery('email me at alex@example.com', 20)).toBeNull();
    expect(findActiveMentionQuery('Just typed @ and space', 14)).toBeNull();
  });

  it('filters candidates by display name and nickname while excluding self and inactive profiles', () => {
    const byName = filterMentionCandidates(PROFILES, 'sam', 'u-alex');
    expect(byName.map((p) => p.id)).toEqual(['u-sam']);

    const byNick = filterMentionCandidates(PROFILES, 'southpaw', 'u-alex');
    expect(byNick.map((p) => p.id)).toEqual(['u-liam']);

    const all = filterMentionCandidates(PROFILES, '', 'u-alex');
    expect(all.some((p) => p.id === 'u-alex')).toBe(false);
    expect(all.some((p) => p.id === 'u-inactive')).toBe(false);
  });

  it('inserts a mention at cursor and preserves surrounding text', () => {
    const active = findActiveMentionQuery('Hey @sa ready tonight?', 7)!;
    const res = insertMention('Hey @sa ready tonight?', active, PROFILES[2]);
    expect(res.text).toBe('Hey @Sam Chen ready tonight?');
    expect(res.cursorPos).toBe('Hey @Sam Chen'.length);

    const activeEnd = findActiveMentionQuery('Nice game @al', 13)!;
    const resEnd = insertMention('Nice game @al', activeEnd, PROFILES[0]);
    expect(resEnd.text).toBe('Nice game @Alex Mercer ');
    expect(resEnd.cursorPos).toBe(resEnd.text.length);
  });

  it('parses mentions longest-name-first and handles punctuation & apostrophes', () => {
    const segments = parseCommentMentions(
      'Huge strike @Alex Mercer! Next up @Liam O’Connor and @Alex, email test@Alex.com',
      PROFILES,
    );

    const mentions = segments.filter((s) => s.type === 'mention');
    expect(mentions.map((m) => (m.type === 'mention' ? m.profile.id : ''))).toEqual([
      'u-alex',
      'u-liam',
      'u-alex-short',
    ]);
  });

  it('extracts unique mentioned profiles and excludes self', () => {
    const mentioned = extractMentionedProfiles(
      '@Sam Chen @Sam Chen and @Alex Mercer great match!',
      PROFILES,
      'u-alex',
    );
    expect(mentioned.map((p) => p.id)).toEqual(['u-sam']);
  });
});
