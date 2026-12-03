import { Innertube, Log, Parser } from 'youtubei.js';
import type { ChatBadge, ChatMessage, MessageSegment, SupportEventType } from '../shared/types.ts';
import { hubState } from './hubState.ts';

Log.setLevel(Log.Level.NONE);
Parser.setParserErrorHandler(() => {
  // Ignore harmless YouTube parser drift for unknown live chat commands/actions
});

let activeLiveChat: { stop: () => void } | null = null;
let ytStatsPollTimer: NodeJS.Timeout | null = null;
let connectionSessionId = 0;

const SUPPORTED_ITEM_TYPES = new Set([
  'LiveChatTextMessage',
  'LiveChatPaidMessage',
  'LiveChatPaidSticker',
  'LiveChatMembershipItem',
  'LiveChatSponsorshipsGiftPurchaseAnnouncement',
]);

export function parseYouTubeVideoId(rawInput: string): string {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    throw new Error('Lütfen bir YouTube canlı yayın bağlantısı veya Video ID girin.');
  }

  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) {
    return trimmed;
  }

  let parsed: URL;
  try {
    parsed = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
  } catch {
    throw new Error('Geçersiz YouTube URL veya Video ID.');
  }

  const host = parsed.hostname.toLowerCase();
  if (host === 'youtu.be') {
    const id = parsed.pathname.split('/').filter(Boolean)[0];
    if (id && /^[a-zA-Z0-9_-]{11}$/.test(id)) return id;
  }

  if (host.endsWith('youtube.com') || host.endsWith('youtube-nocookie.com')) {
    const vParam = parsed.searchParams.get('v');
    if (vParam && /^[a-zA-Z0-9_-]{11}$/.test(vParam)) return vParam;

    const parts = parsed.pathname.split('/').filter(Boolean);
    if (
      parts.length >= 2 &&
      ['live', 'shorts', 'embed', 'video', 'v'].includes(parts[0].toLowerCase()) &&
      /^[a-zA-Z0-9_-]{11}$/.test(parts[1])
    ) {
      return parts[1];
    }
    const candidate = parts[parts.length - 1];
    if (candidate && /^[a-zA-Z0-9_-]{11}$/.test(candidate)) return candidate;
  }

  throw new Error('YouTube Video ID çıkarılamadı. Örnek: https://www.youtube.com/watch?v=...');
}

function safeGoogleCdnUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string' || !raw) return undefined;
  try {
    const url = new URL(raw.startsWith('//') ? `https:${raw}` : raw);
    const isGoogleCdn = /(^|\.)(gstatic\.com|ggpht\.com|googleusercontent\.com|ytimg\.com)$/.test(
      url.hostname
    );
    return url.protocol === 'https:' && isGoogleCdn ? url.href : undefined;
  } catch {
    return undefined;
  }
}

function resolveYouTubeMessage(item: any): { text: string; segments: MessageSegment[] } {
  const message = item?.message;
  const segments: MessageSegment[] = [];
  const plainParts: string[] = [];

  if (Array.isArray(message?.runs)) {
    for (const run of message.runs) {
      if (run?.emoji) {
        const emojiName = String(
          run.emoji.shortcuts?.[0] || run.emoji.emoji_id || 'emoji'
        );
        const emojiUrl = safeGoogleCdnUrl(run.emoji?.image?.[0]?.url);
        if (emojiUrl) {
          segments.push({
            type: 'emote',
            id: String(run.emoji.emoji_id || emojiName),
            name: emojiName,
            url: emojiUrl,
          });
          plainParts.push(emojiName);
        } else {
          segments.push({ type: 'text', value: emojiName });
          plainParts.push(emojiName);
        }
      } else if (run?.text != null) {
        const val = String(run.text);
        segments.push({ type: 'text', value: val });
        plainParts.push(val);
      }
    }
  } else if (typeof message === 'string') {
    segments.push({ type: 'text', value: message });
    plainParts.push(message);
  } else if (typeof message?.toString === 'function') {
    const val = String(message.toString());
    if (val && val !== '[object Object]') {
      segments.push({ type: 'text', value: val });
      plainParts.push(val);
    }
  }

  return {
    text: plainParts.join('').trim(),
    segments,
  };
}

function extractYouTubeBadges(rawBadges: any): ChatBadge[] {
  if (!Array.isArray(rawBadges)) return [];

  const badges: ChatBadge[] = [];
  for (const badge of rawBadges.slice(0, 4)) {
    const tooltip = String(badge?.tooltip || '').toLowerCase();
    const iconType = String(badge?.icon_type || '').toLowerCase();

    if (iconType.includes('owner') || tooltip.includes('owner')) {
      badges.push({ type: 'broadcaster', label: 'Yayıncı' });
    } else if (iconType.includes('moderator') || tooltip.includes('moderator')) {
      badges.push({ type: 'moderator', label: 'Mod' });
    } else if (iconType.includes('verified') || tooltip.includes('verified')) {
      badges.push({ type: 'verified', label: 'Doğrulanmış' });
    } else if (badge?.custom_thumbnail || tooltip.includes('member')) {
      const imageUrl = safeGoogleCdnUrl(badge?.custom_thumbnail?.[0]?.url);
      badges.push(imageUrl ? { type: 'member', label: 'Üye', imageUrl } : { type: 'member', label: 'Üye' });
    }
  }
  return badges;
}

function normalizeYouTubeAction(action: any): ChatMessage | null {
  if (!action || action.type !== 'AddChatItemAction') return null;

  const item = action.item;
  if (!item) return null;

  const itemType = String(item.type || '').trim();
  if (!SUPPORTED_ITEM_TYPES.has(itemType)) return null;

  const isGiftPurchase = itemType === 'LiveChatSponsorshipsGiftPurchaseAnnouncement';
  const isMembership = itemType === 'LiveChatMembershipItem';
  const isPaid =
    itemType === 'LiveChatPaidMessage' || itemType === 'LiveChatPaidSticker';

  const authorName = isGiftPurchase
    ? String(item.header?.author_name?.text || 'YouTube Kullanıcısı')
    : String(item.author?.name || 'YouTube Kullanıcısı');

  const badges = extractYouTubeBadges(
    isGiftPurchase ? item.header?.author_badges : item.author?.badges
  );

  let { text, segments } = resolveYouTubeMessage(item);

  if (!text && isMembership) {
    const sub = String(item.header_subtext?.text || item.header_primary_text?.text || 'Yeni üye');
    text = sub;
    segments = [{ type: 'text', value: sub }];
  } else if (!text && isGiftPurchase) {
    const giftText = String(item.header?.primary_text?.text || 'Hediye üyelik gönderdi');
    text = giftText;
    segments = [{ type: 'text', value: giftText }];
  } else if (!text && isPaid) {
    const paidFallback = String(item.purchase_amount || 'Super Chat');
    text = paidFallback;
    segments = [{ type: 'text', value: paidFallback }];
  }

  if (!text && segments.length === 0) return null;

  let highlightLabel: string | undefined;
  let eventType: SupportEventType | undefined;
  if (isPaid) {
    const amt = String(item.purchase_amount || '').trim();
    highlightLabel = amt ? `Super Chat · ${amt}` : 'Super Chat';
    eventType = 'superchat';
  } else if (isMembership) {
    highlightLabel = 'Üyelik';
    eventType = 'membership';
  } else if (isGiftPurchase) {
    highlightLabel = 'Hediye Üyelik';
    eventType = 'gift';
  }

  const isMod = badges.some((b) => b.type === 'moderator');
  const isOwner = badges.some((b) => b.type === 'broadcaster');

  const rawId = String(
    item.id || item.timestamp_usec || `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  );

  return {
    id: `yt-${rawId}`,
    platform: 'youtube',
    author: authorName,
    authorColor: isOwner ? '#FACC15' : isMod ? '#60A5FA' : '#F87171',
    badges,
    text,
    segments,
    timestamp: Date.now(),
    highlightLabel,
    eventType,
  };
}

function parseHumanCount(
  raw: unknown,
  allowCompact = true
): { value: number; isCompact: boolean } | null {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) && raw >= 0 ? { value: Math.round(raw), isCompact: false } : null;
  }
  const text =
    raw && typeof raw === 'object' && typeof (raw as { toString?: () => string }).toString === 'function'
      ? String((raw as { toString: () => string }).toString())
      : typeof raw === 'string'
        ? raw
        : '';
  const cleaned = text.trim();
  if (!cleaned || cleaned === '[object Object]') return null;

  const compactMatch = cleaned.match(/(\d+(?:[.,]\d+)?)\s*([kmb]|bn)\b/i);
  if (compactMatch) {
    if (!allowCompact) return null;
    const base = Number(compactMatch[1].replace(',', '.'));
    const unit = compactMatch[2].toLowerCase();
    if (Number.isFinite(base)) {
      const mult =
        unit === 'm' ? 1_000_000 : unit === 'k' || unit === 'b' || unit === 'bn' ? 1_000 : 1;
      return { value: Math.round(base * mult), isCompact: true };
    }
  }

  const numMatch = cleaned.match(/\d[\d.,\s\u00a0]*/);
  if (!numMatch) return null;
  const digitsOnly = numMatch[0].replace(/[^\d]/g, '');
  if (!digitsOnly) return null;
  const parsed = Number(digitsOnly);
  return Number.isFinite(parsed) && parsed >= 0 ? { value: parsed, isCompact: false } : null;
}

function extractViewerCountFromNode(viewObj: any): {
  isLive: boolean | null;
  count: number | null;
} {
  if (!viewObj) return { isLive: null, count: null };
  const node = viewObj.view_count_node ?? viewObj;
  const isLive = typeof node?.is_live === 'boolean' ? node.is_live : null;

  const unlabeled = parseHumanCount(node?.unlabeled_view_count_value)?.value ?? null;
  const fullTextCount = parseHumanCount(node?.view_count)?.value ?? null;
  const original =
    typeof node?.original_view_count === 'number' && Number.isFinite(node.original_view_count)
      ? node.original_view_count
      : null;

  let count: number | null = null;
  if (unlabeled !== null) {
    count = unlabeled;
  } else if (fullTextCount !== null && original !== null) {
    count = fullTextCount > original ? fullTextCount : original;
  } else {
    count = original ?? fullTextCount;
  }

  return { isLive, count };
}

function readInitialViewerCount(info: any): number | null {
  const { isLive, count } = extractViewerCountFromNode(info?.primary_info?.view_count);
  if (isLive === false) return null;
  return count;
}

function readInitialLikeCount(info: any): number | null {
  const raw = info?.basic_info?.like_count;
  return typeof raw === 'number' && Number.isFinite(raw) ? raw : null;
}

export async function connectYouTube(rawInput: string): Promise<void> {
  disconnectYouTube(false);
  const mySession = ++connectionSessionId;

  const videoId = parseYouTubeVideoId(rawInput);

  hubState.updateConnection('youtube', {
    status: 'connecting',
    target: videoId,
    channelTitle: videoId,
    viewerCount: null,
    likeCount: null,
    error: undefined,
  });

  try {
    const client = await Innertube.create({
      retrieve_player: false,
    });
    if (mySession !== connectionSessionId) return;

    const info = await client.getInfo(videoId);
    if (mySession !== connectionSessionId) return;

    const title = info.basic_info?.title || info.basic_info?.author || videoId;
    const initialViewers = readInitialViewerCount(info);
    const initialLikes = readInitialLikeCount(info);
    const liveChat = info.getLiveChat();

    if (!liveChat) {
      throw new Error('Bu videoda aktif bir canlı sohbet bulunamadı.');
    }

    activeLiveChat = liveChat;

    liveChat.on('start', () => {
      if (mySession !== connectionSessionId) return;
      hubState.updateConnection('youtube', {
        status: 'connected',
        target: videoId,
        channelTitle: title,
        viewerCount: initialViewers,
        likeCount: initialLikes,
        error: undefined,
      });
    });

    liveChat.on('metadata-update', (metadata: any) => {
      if (mySession !== connectionSessionId) return;
      const patch: { viewerCount?: number | null; likeCount?: number | null } = {};
      const current = hubState.getConnection('youtube');

      const { isLive, count } = extractViewerCountFromNode(metadata?.views);
      if (isLive === false) {
        if (current.viewerCount !== null) {
          patch.viewerCount = null;
        }
      } else if (typeof count === 'number' && current.viewerCount !== count) {
        patch.viewerCount = count;
      }

      const nextLikesParsed =
        parseHumanCount(metadata?.likes?.default_text) ??
        parseHumanCount(metadata?.likes?.toggled_text);
      if (
        nextLikesParsed &&
        (!nextLikesParsed.isCompact || current.likeCount === null) &&
        current.likeCount !== nextLikesParsed.value
      ) {
        patch.likeCount = nextLikesParsed.value;
      }

      if ('viewerCount' in patch || 'likeCount' in patch) {
        hubState.updateConnection('youtube', patch);
      }
    });

    liveChat.on('chat-update', (action: any) => {
      if (mySession !== connectionSessionId) return;

      if (action?.type === 'MarkChatItemAsDeletedAction') {
        const deletedId = action?.target_item_id;
        if (deletedId) {
          hubState.deleteMessage(`yt-${String(deletedId)}`);
        }
        return;
      }

      const normalized = normalizeYouTubeAction(action);
      if (normalized) {
        hubState.addMessage(normalized);
      }
    });

    liveChat.on('error', (err: unknown) => {
      if (mySession !== connectionSessionId) return;
      const msg = err instanceof Error ? err.message : String(err);
      if (/\w+(Command|Action) not found/.test(msg)) {
        return;
      }
      hubState.updateConnection('youtube', {
        status: 'error',
        error: msg || 'YouTube sohbet bağlantısında hata oluştu.',
      });
    });

    liveChat.on('end', () => {
      if (mySession !== connectionSessionId) return;
      if (ytStatsPollTimer) {
        clearInterval(ytStatsPollTimer);
        ytStatsPollTimer = null;
      }
      hubState.updateConnection('youtube', {
        status: 'idle',
        viewerCount: null,
        error: 'YouTube canlı sohbeti sona erdi.',
      });
      activeLiveChat = null;
    });

    liveChat.start();

    ytStatsPollTimer = setInterval(async () => {
      if (mySession !== connectionSessionId) return;
      try {
        const freshInfo = await client.getInfo(videoId);
        if (mySession !== connectionSessionId) return;
        const freshViewers = readInitialViewerCount(freshInfo);
        const freshLikes = readInitialLikeCount(freshInfo);
        const current = hubState.getConnection('youtube');
        const patch: { viewerCount?: number | null; likeCount?: number | null } = {};
        if (freshViewers !== null && current.viewerCount !== freshViewers) {
          patch.viewerCount = freshViewers;
        }
        if (freshLikes !== null && current.likeCount !== freshLikes) {
          patch.likeCount = freshLikes;
        }
        if ('viewerCount' in patch || 'likeCount' in patch) {
          hubState.updateConnection('youtube', patch);
        }
      } catch {
        // Ignore transient stats refresh errors
      }
    }, 12000);

    hubState.updateConnection('youtube', {
      status: 'connected',
      target: videoId,
      channelTitle: title,
      viewerCount: initialViewers,
      likeCount: initialLikes,
      error: undefined,
    });
  } catch (err) {
    if (mySession !== connectionSessionId) return;
    if (ytStatsPollTimer) {
      clearInterval(ytStatsPollTimer);
      ytStatsPollTimer = null;
    }
    const message = err instanceof Error ? err.message : 'YouTube canlı sohbete bağlanılamadı.';
    hubState.updateConnection('youtube', {
      status: 'error',
      viewerCount: null,
      likeCount: null,
      error: message,
    });
    throw new Error(message);
  }
}

export function disconnectYouTube(updateState = true): void {
  connectionSessionId += 1;
  if (ytStatsPollTimer) {
    clearInterval(ytStatsPollTimer);
    ytStatsPollTimer = null;
  }
  if (activeLiveChat) {
    try {
      activeLiveChat.stop();
    } catch {
      // ignore stop errors
    }
    activeLiveChat = null;
  }

  if (updateState) {
    hubState.updateConnection('youtube', {
      status: 'idle',
      target: '',
      channelTitle: undefined,
      viewerCount: null,
      likeCount: null,
      error: undefined,
    });
  }
}
