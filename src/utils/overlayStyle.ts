import type { ChatFilterSettings, ChatMessage, OverlayFontFamily } from '../shared/types';

const KNOWN_BOT_NAMES = new Set([
  'nightbot',
  'streamelements',
  'streamlabs',
  'botrix',
  'fossabot',
  'kickbot',
  'moobot',
  'wizebot',
  'commanderroot',
  'kofistreambot',
]);

export function hexToRgba(hex: string, alphaPercent: number, fallback = '15, 19, 26'): string {
  const alpha = Math.max(0, Math.min(1, alphaPercent / 100));
  if (/^#[0-9a-fA-F]{6}$/.test(hex)) {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  return `rgba(${fallback}, ${alpha})`;
}

export function resolveOverlayFontFamily(fontFamily: OverlayFontFamily): string {
  switch (fontFamily) {
    case 'inter':
      return '"Inter", ui-sans-serif, system-ui, sans-serif';
    case 'jetbrains-mono':
      return '"JetBrains Mono", ui-monospace, SFMono-Regular, monospace';
    case 'system':
      return 'ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    default:
      return '"Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif';
  }
}

export function shouldFilterChatMessage(
  msg: ChatMessage,
  filter?: ChatFilterSettings
): boolean {
  if (!filter || msg.eventType) return false;

  if (filter.hideCommands && msg.text.trimStart().startsWith('!')) {
    return true;
  }

  if (filter.hideBots) {
    const lowerAuthor = msg.author.trim().toLowerCase();
    if (KNOWN_BOT_NAMES.has(lowerAuthor)) {
      return true;
    }
    if (msg.badges.some((b) => b.type.toLowerCase() === 'bot')) {
      return true;
    }
  }

  return false;
}

export function isQuestionMessage(
  msg: ChatMessage,
  channelHints: string[] = []
): boolean {
  if (msg.eventType) return false;
  const text = msg.text.trim();
  if (!text || text.startsWith('!')) return false;
  if (text.includes('?')) return true;

  const lower = text.toLowerCase();
  for (const hint of channelHints) {
    const clean = hint.trim().replace(/^@/, '').toLowerCase();
    if (clean && !clean.startsWith('chatroom-') && lower.includes(`@${clean}`)) {
      return true;
    }
  }
  return false;
}
