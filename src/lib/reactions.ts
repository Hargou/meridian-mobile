export const REACTION_EMOJI = ['🔥', '😂', '🤯', '❤️', '👏'] as const;
export type ReactionEmoji = (typeof REACTION_EMOJI)[number];

export function isReactionEmoji(value: unknown): value is ReactionEmoji {
  return typeof value === 'string' && (REACTION_EMOJI as readonly string[]).includes(value);
}

export interface ReactionEvent {
  emoji: ReactionEmoji;
  name: string;
  playerId: string;
}

/** Read a reaction the server echoed (nested { type: 'reaction', reaction } or flat). */
export function parseReaction(data: unknown): ReactionEvent | null {
  if (!data || typeof data !== 'object') return null;
  const record = data as Record<string, unknown>;
  if (record.type !== 'react' && record.type !== 'reaction') return null;
  const payload =
    record.reaction && typeof record.reaction === 'object'
      ? (record.reaction as Record<string, unknown>)
      : record;
  const emoji = payload.emoji;
  if (!isReactionEmoji(emoji)) return null;
  const name = typeof payload.name === 'string' && payload.name.trim() ? payload.name.trim() : 'Someone';
  const playerId = typeof payload.playerId === 'string' ? payload.playerId : '';
  return { emoji, name, playerId };
}
