import type { AppState, NextMoveAction } from '@/types/database';
import { computePlayerStats } from './bowling';

/**
 * Computes a prioritized stack of guided next moves across all of a player's active
 * leagues, tournaments, match proposals, invites, score confirmations, handicap nudges, and calendar syncs.
 */
export function computeNextMoves(
  userId: string,
  state: AppState,
  nowMs: number = Date.now(),
): NextMoveAction[] {
  const actions: NextMoveAction[] = [];

  const activeSeason =
    state.seasons.find((s) => s.status === 'active') ?? state.seasons[0] ?? null;
  const stats = computePlayerStats(userId, state.games, activeSeason, state.challenges, nowMs);

  if (stats.handicapStatus === 'expiring_soon') {
    actions.push({
      id: `nm-hcp-expiring-${userId}`,
      priority: 2,
      kind: 'handicap_expiring',
      title: `Keep your +${stats.currentHandicap} handicap active (${stats.daysUntilHandicapReset}d left)`,
      subtitle:
        'Play a league, tournament, or 3-game competitive match before 3 months of inactivity resets it.',
      ctaLabel: 'Play Rated Match',
      linkTo: '/feed?tab=challenges',
      badgeText: 'Handicap Expiring',
    });
  } else if (stats.handicapStatus === 'expired') {
    actions.push({
      id: `nm-hcp-expired-${userId}`,
      priority: 4,
      kind: 'handicap_expired',
      title: 'Re-establish your official handicap',
      subtitle:
        'No rated matches in over 3 months. Complete 3 competitive 3-game matches to unlock your handicap.',
      ctaLabel: 'Book Rated Match',
      linkTo: '/feed?tab=challenges',
      badgeText: 'Handicap Reset',
    });
  }

  const getTeamName = (id: string) => state.teams.find((t) => t.id === id)?.name ?? 'Opponent';
  const getProfileName = (id?: string | null) =>
    state.profiles.find((p) => p.id === id)?.display_name ?? 'Clubmate';
  const isExported = (entityType: string, entityId: string) =>
    state.calendarExports.some(
      (c) => c.user_id === userId && c.entity_type === entityType && c.entity_id === entityId,
    );

  const myEntries = state.seasonEntries.filter((e) => e.player_id === userId && e.team_id);
  const myTeamIds = new Set(myEntries.map((e) => e.team_id as string));

  // 1. League/Tournament matches awaiting opponent's 1-tap score confirmation
  for (const m of state.matches) {
    if (m.score_status !== 'pending_confirmation') continue;
    if (!myTeamIds.has(m.home_team_id) && !myTeamIds.has(m.away_team_id)) continue;
    if (m.submitted_by === userId) continue;

    // Check if submitter is on my team (in doubles, partner shouldn't be sole confirmer — opponent confirms)
    const submitterTeamId = state.seasonEntries.find(
      (e) => e.season_id === m.season_id && e.player_id === m.submitted_by,
    )?.team_id;
    const myTeamId = myTeamIds.has(m.home_team_id) ? m.home_team_id : m.away_team_id;
    if (submitterTeamId === myTeamId) continue;

    const season = state.seasons.find((s) => s.id === m.season_id);
    const oppId = m.home_team_id === myTeamId ? m.away_team_id : m.home_team_id;
    actions.push({
      id: `nm-confirm-match-${m.id}`,
      priority: 1,
      kind: 'confirm_match_score',
      title: `Confirm score vs ${getTeamName(oppId)}`,
      subtitle: `${season?.name ?? 'League'} • Round ${m.round_number} (${m.home_total_pins} - ${m.away_total_pins} pins)`,
      ctaLabel: 'Review & Confirm',
      linkTo: `/compete?seasonId=${m.season_id}&tab=matches`,
      badgeText: 'Confirm Score',
      entityType: 'match',
      entityId: m.id,
      seasonId: m.season_id,
    });
  }

  // 2. Competitive/Practice challenge scores awaiting my confirmation
  for (const c of state.challenges) {
    if (c.score_status !== 'pending_confirmation') continue;
    if (c.challenger_id !== userId && c.opponent_id !== userId) continue;
    if (c.submitted_by === userId) continue;
    const otherId = c.challenger_id === userId ? c.opponent_id : c.challenger_id;
    actions.push({
      id: `nm-confirm-chal-${c.id}`,
      priority: 1,
      kind: 'confirm_challenge_score',
      title: `Confirm match score vs ${getProfileName(otherId)}`,
      subtitle: `${c.challenger_score ?? 0} - ${c.opponent_score ?? 0} • ${c.alley_name}`,
      ctaLabel: 'Confirm Result',
      linkTo: '/feed?tab=challenges',
      badgeText: 'Confirm Score',
      entityType: 'challenge',
      entityId: c.id,
    });
  }

  // 3. Incoming match time proposals awaiting Accept / Counter-propose
  for (const p of state.matchTimeProposals) {
    if (p.is_confirmed || p.status === 'declined' || p.status === 'countered') continue;
    if (p.proposed_by === userId) continue;
    const match = state.matches.find((m) => m.id === p.match_id);
    if (!match || match.status === 'completed') continue;
    if (!myTeamIds.has(match.home_team_id) && !myTeamIds.has(match.away_team_id)) continue;

    const alreadyVoted = state.matchTimeVotes.some(
      (v) => v.proposal_id === p.id && v.player_id === userId,
    );
    if (alreadyVoted) continue;

    const myTeamId = myTeamIds.has(match.home_team_id) ? match.home_team_id : match.away_team_id;
    const oppId = match.home_team_id === myTeamId ? match.away_team_id : match.home_team_id;
    const season = state.seasons.find((s) => s.id === match.season_id);
    const when = new Date(p.proposed_at).toLocaleString([], {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

    actions.push({
      id: `nm-prop-${p.id}`,
      priority: 2,
      kind: 'respond_proposal',
      title: `Time proposed vs ${getTeamName(oppId)}`,
      subtitle: `${season?.name ?? 'League'} • ${when} at ${p.alley_name}`,
      ctaLabel: 'Accept / Counter',
      linkTo: `/compete?seasonId=${match.season_id}&tab=matches`,
      badgeText: 'Time Proposed',
      entityType: 'match',
      entityId: match.id,
      seasonId: match.season_id,
    });
  }

  // 4. Incoming Practice / Competitive invites awaiting Accept / Counter / Decline
  for (const c of state.challenges) {
    if (c.status !== 'pending') continue;
    if (c.opponent_id !== userId && c.counter_proposed_by !== userId) {
      if (c.opponent_id !== userId) continue;
    }
    if (c.counter_proposed_by === userId) continue;

    const isPractice = c.challenge_mode === 'practice';
    const when = new Date(c.counter_proposed_at ?? c.proposed_at).toLocaleString([], {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

    actions.push({
      id: `nm-invite-${c.id}`,
      priority: 3,
      kind: 'respond_invite',
      title: `${isPractice ? 'Practice invite' : 'Competitive match'} from ${getProfileName(c.challenger_id)}`,
      subtitle: `${when} at ${c.counter_alley_name ?? c.alley_name}${c.stakes ? ` • ${c.stakes}` : ''}`,
      ctaLabel: 'Respond',
      linkTo: '/feed?tab=challenges',
      badgeText: isPractice ? 'Practice' : 'Official Match',
      entityType: 'challenge',
      entityId: c.id,
    });
  }

  // 5. Overdue or Current-round unbooked matches needing scheduling
  for (const season of state.seasons) {
    if (season.status !== 'active') continue;
    const entry = myEntries.find((e) => e.season_id === season.id);
    if (!entry?.team_id) continue;

    const myMatches = state.matches.filter(
      (m) =>
        m.season_id === season.id &&
        m.status !== 'completed' &&
        (m.home_team_id === entry.team_id || m.away_team_id === entry.team_id) &&
        m.home_team_id !== 'TBD' &&
        m.away_team_id !== 'TBD',
    );

    for (const m of myMatches) {
      const oppId = m.home_team_id === entry.team_id ? m.away_team_id : m.home_team_id;
      const isOverdue = m.round_number < season.current_round;
      const isCurrent = m.round_number === season.current_round;
      const hasConfirmedProp = state.matchTimeProposals.some(
        (p) => p.match_id === m.id && p.is_confirmed,
      );

      if (m.status === 'booked' && m.scheduled_at && !isExported('match', m.id)) {
        const when = new Date(m.scheduled_at).toLocaleString([], {
          weekday: 'short',
          month: 'short',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        });
        actions.push({
          id: `nm-cal-match-${m.id}`,
          priority: 6,
          kind: 'add_to_calendar',
          title: `Add Round ${m.round_number} vs ${getTeamName(oppId)} to calendar`,
          subtitle: `${when} • ${m.alley_name ?? 'Metro Lanes'}`,
          ctaLabel: 'Add to Calendar',
          linkTo: `/compete?seasonId=${season.id}&tab=matches`,
          badgeText: 'Calendar',
          entityType: 'match',
          entityId: m.id,
          seasonId: season.id,
          calendarEvent: {
            title: `${season.name} R${m.round_number}: vs ${getTeamName(oppId)}`,
            location: `${m.alley_name ?? 'Metro Lanes'}${m.lane_info ? ` (${m.lane_info})` : ''}`,
            description: `High-Rollers ${season.name} Round ${m.round_number} match.`,
            startsAtIso: m.scheduled_at,
          },
        });
        continue;
      }

      if (m.status === 'scheduled' && !hasConfirmedProp && (isOverdue || isCurrent)) {
        actions.push({
          id: `nm-sched-${m.id}`,
          priority: isOverdue ? 4 : 5,
          kind: isOverdue ? 'schedule_overdue' : 'schedule_current_round',
          title: isOverdue
            ? `Catch up Round ${m.round_number} vs ${getTeamName(oppId)}`
            : `Schedule Round ${m.round_number} vs ${getTeamName(oppId)}`,
          subtitle: `${season.name} • Propose a lane time so you both stay on track`,
          ctaLabel: 'Propose Time',
          linkTo: `/compete?seasonId=${season.id}&tab=matches`,
          badgeText: isOverdue ? 'Overdue' : `Round ${m.round_number}`,
          entityType: 'match',
          entityId: m.id,
          seasonId: season.id,
        });
      }
    }
  }

  // 6. Accepted challenges not yet added to calendar
  for (const c of state.challenges) {
    if (c.status !== 'accepted') continue;
    if (c.challenger_id !== userId && c.opponent_id !== userId) continue;
    if (isExported('challenge', c.id)) continue;

    const otherId = c.challenger_id === userId ? c.opponent_id : c.challenger_id;
    const startsAt = c.counter_proposed_at ?? c.proposed_at;
    const alley = c.counter_alley_name ?? c.alley_name;
    actions.push({
      id: `nm-cal-chal-${c.id}`,
      priority: 6,
      kind: 'add_to_calendar',
      title: `Add ${c.challenge_mode === 'practice' ? 'Practice' : 'Match'} vs ${getProfileName(otherId)} to calendar`,
      subtitle: `${new Date(startsAt).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })} • ${alley}`,
      ctaLabel: 'Add to Calendar',
      linkTo: '/feed?tab=challenges',
      badgeText: 'Calendar',
      entityType: 'challenge',
      entityId: c.id,
      calendarEvent: {
        title: `${c.challenge_mode === 'practice' ? 'Bowling Practice' : 'Official Bowling Match'} vs ${getProfileName(otherId)}`,
        location: alley,
        description: c.stakes ? `Stakes: ${c.stakes}` : 'High-Rollers bowling session',
        startsAtIso: startsAt,
      },
    });
  }

  return actions.sort((a, b) => a.priority - b.priority);
}
