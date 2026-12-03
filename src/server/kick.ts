import https from 'https';
import crypto from 'crypto';
import WebSocket from 'ws';
import type { ChatBadge, ChatMessage, MessageSegment } from '../shared/types.ts';
import { hubState } from './hubState.ts';

const EMOTE_PATTERN = /\[emote:(\d+):([a-zA-Z0-9_+-]+)\]/g;
const HEX_COLOR_PATTERN = /^#[0-9a-fA-F]{6}$/;

let activeSocket: WebSocket | null = null;
let pingTimer: NodeJS.Timeout | null = null;
let statsPollTimer: NodeJS.Timeout | null = null;
let reconnectTimer: NodeJS.Timeout | null = null;
let intentionalClose = false;
let currentSlug = '';
let currentChannelId = '';
let currentChatroomId = '';
let currentLivestreamId = '';
let reconnectAttempt = 0;
let kickSessionId = 0;
let currentSubBadges: Array<{ months: number; url: string }> = [];

export function parseKickTarget(rawInput: string): { slug: string; chatroomId?: string } {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    throw new Error('Lütfen bir Kick kanal adı, URL veya Chatroom ID girin.');
  }

  const directIdMatch = trimmed.match(/^(?:chatroom:)?(\d{3,12})$/i);
  if (directIdMatch) {
    return { slug: `chatroom-${directIdMatch[1]}`, chatroomId: directIdMatch[1] };
  }

  if (/^(https?:\/\/)?(www\.)?kick\.com\//i.test(trimmed)) {
    let parsed: URL;
    try {
      parsed = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
    } catch {
      throw new Error('Geçersiz Kick URL formatı.');
    }

    const hostname = parsed.hostname.toLowerCase();
    if (hostname !== 'kick.com' && hostname !== 'www.kick.com') {
      throw new Error('Lütfen geçerli bir kick.com bağlantısı girin.');
    }

    const segments = parsed.pathname.split('/').filter(Boolean);
    if (segments.length === 0) {
      throw new Error('Kick kanal adı URL içinde bulunamadı.');
    }

    const slug = segments[0].toLowerCase();
    if (!/^[a-zA-Z0-9_-]{2,40}$/.test(slug)) {
      throw new Error('Geçersiz Kick kanal adı.');
    }
    return { slug };
  }

  const cleanSlug = trimmed.replace(/^@/, '').toLowerCase();
  if (!/^[a-zA-Z0-9_-]{2,40}$/.test(cleanSlug)) {
    throw new Error('Kanal adı yalnızca harf, rakam, alt çizgi (_) ve tire (-) içerebilir.');
  }

  return { slug: cleanSlug };
}

function httpsGetJson<T>(url: string): Promise<{ status: number; data: T | null }> {
  return new Promise((resolve, reject) => {
    const req = https.get(
      url,
      {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
          Accept: 'application/json',
        },
        timeout: 10000,
      },
      (res) => {
        let raw = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => {
          raw += chunk;
        });
        res.on('end', () => {
          const status = res.statusCode ?? 0;
          try {
            resolve({ status, data: raw ? (JSON.parse(raw) as T) : null });
          } catch {
            resolve({ status, data: null });
          }
        });
      }
    );

    req.on('timeout', () => {
      req.destroy(new Error('Kick API isteği zaman aşımına uğradı.'));
    });
    req.on('error', reject);
  });
}

interface KickSubscriberBadge {
  id?: number;
  months?: number;
  badge_image?: { src?: string };
}

interface KickChannelResponse {
  id?: number;
  slug?: string;
  user?: { username?: string };
  chatroom?: { id?: number };
  livestream?: {
    id?: number;
    is_live?: boolean;
    viewer_count?: number;
    viewers?: number;
  } | null;
  subscriber_badges?: KickSubscriberBadge[];
}

interface KickLivestreamEndpointResponse {
  data?: {
    id?: number;
    viewers?: number;
  } | null;
}

interface KickCurrentViewerItem {
  livestream_id?: number;
  viewers?: number;
}

function safeKickAssetUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string' || !raw) return undefined;
  try {
    const url = new URL(raw.startsWith('//') ? `https:${raw}` : raw);
    const host = url.hostname.toLowerCase();
    const isKickHost = host === 'kick.com' || host.endsWith('.kick.com');
    return url.protocol === 'https:' && isKickHost ? url.href : undefined;
  } catch {
    return undefined;
  }
}

function extractSubscriberBadges(
  rawBadges: KickSubscriberBadge[] | undefined
): Array<{ months: number; url: string }> {
  if (!Array.isArray(rawBadges)) return [];
  return rawBadges
    .map((b) => ({
      months: typeof b.months === 'number' && Number.isFinite(b.months) ? Math.max(1, b.months) : 1,
      url: safeKickAssetUrl(b.badge_image?.src) || '',
    }))
    .filter((b) => b.url.length > 0)
    .sort((a, b) => a.months - b.months);
}

function resolveSubscriberBadgeUrl(months: number): string | undefined {
  if (currentSubBadges.length === 0) return undefined;
  let matched: string | undefined;
  for (const tier of currentSubBadges) {
    if (months >= tier.months) {
      matched = tier.url;
    }
  }
  return matched ?? currentSubBadges[0]?.url;
}

async function resolveKickChatroom(slug: string): Promise<{
  channelId: string;
  chatroomId: string;
  livestreamId: string;
  title: string;
  viewerCount: number | null;
  subBadges: Array<{ months: number; url: string }>;
}> {
  const endpoints = [
    `https://kick.com/api/v2/channels/${encodeURIComponent(slug)}`,
    `https://kick.com/api/v1/channels/${encodeURIComponent(slug)}`,
  ];

  let blockedBySecurity = false;

  for (const url of endpoints) {
    try {
      const { status, data } = await httpsGetJson<KickChannelResponse>(url);

      if (status === 403 || status === 429) {
        blockedBySecurity = true;
        continue;
      }

      if (status === 404) {
        throw new Error(`"${slug}" adlı Kick kanalı bulunamadı.`);
      }

      if (status >= 200 && status < 300 && data) {
        const chatroomId = data.chatroom?.id;
        const channelId = data.id;
        if (typeof chatroomId === 'number' && chatroomId > 0) {
          const displayTitle = data.user?.username || data.slug || slug;
          const rawViewers = data.livestream?.viewer_count ?? data.livestream?.viewers;
          const isLive = data.livestream ? data.livestream.is_live !== false : false;
          const viewerCount =
            isLive && typeof rawViewers === 'number' && Number.isFinite(rawViewers)
              ? rawViewers
              : null;
          const livestreamId =
            typeof data.livestream?.id === 'number' && data.livestream.id > 0
              ? String(data.livestream.id)
              : '';
          return {
            channelId: typeof channelId === 'number' && channelId > 0 ? String(channelId) : '',
            chatroomId: String(chatroomId),
            livestreamId,
            title: displayTitle,
            viewerCount,
            subBadges: extractSubscriberBadges(data.subscriber_badges),
          };
        }
      }
    } catch (err) {
      if (err instanceof Error && err.message.includes('bulunamadı')) {
        throw err;
      }
    }
  }

  if (blockedBySecurity) {
    const err = new Error(
      `Kick güvenlik koruması isteği engelledi. Tarayıcından "kick.com/api/v2/channels/${slug}" adresini açıp chatroom id numarasını aşağıdaki Chatroom ID alanına yapıştırabilirsin.`
    ) as Error & { requiresChatroomId?: boolean };
    err.requiresChatroomId = true;
    throw err;
  }

  const err = new Error(
    `Kick kanal bilgisi otomatik alınamadı. Chatroom ID numarasını doğrudan girerek bağlanabilirsin.`
  ) as Error & { requiresChatroomId?: boolean };
  err.requiresChatroomId = true;
  throw err;
}

function applyKickViewerUpdate(nextViewerCount: number | null): void {
  const current = hubState.getConnection('kick').viewerCount ?? null;
  if (current !== nextViewerCount) {
    hubState.updateConnection('kick', { viewerCount: nextViewerCount });
  }
}

async function refreshKickViewerCount(slug: string, sessionId: number): Promise<void> {
  if (intentionalClose || sessionId !== kickSessionId) return;

  if (currentLivestreamId) {
    try {
      const { status, data } = await httpsGetJson<KickCurrentViewerItem[]>(
        `https://kick.com/current-viewers?ids[]=${encodeURIComponent(currentLivestreamId)}`
      );
      if (intentionalClose || sessionId !== kickSessionId) return;
      if (status >= 200 && status < 300 && Array.isArray(data)) {
        const matched =
          data.find((item) => String(item?.livestream_id ?? '') === currentLivestreamId) ?? data[0];
        if (matched && typeof matched.viewers === 'number' && Number.isFinite(matched.viewers)) {
          applyKickViewerUpdate(matched.viewers);
          return;
        }
        if (data.length === 0) {
          currentLivestreamId = '';
        }
      }
    } catch {
      // Fall through to livestream/channel endpoints
    }
  }

  if (!slug || slug.startsWith('chatroom-') || intentionalClose || sessionId !== kickSessionId) {
    return;
  }

  try {
    const { status, data } = await httpsGetJson<KickLivestreamEndpointResponse>(
      `https://kick.com/api/v2/channels/${encodeURIComponent(slug)}/livestream`
    );
    if (intentionalClose || sessionId !== kickSessionId) return;
    if (status >= 200 && status < 300 && data && 'data' in data) {
      if (data.data === null) {
        currentLivestreamId = '';
        applyKickViewerUpdate(null);
        return;
      }
      if (data.data) {
        if (typeof data.data.id === 'number' && data.data.id > 0) {
          currentLivestreamId = String(data.data.id);
        }
        if (typeof data.data.viewers === 'number' && Number.isFinite(data.data.viewers)) {
          applyKickViewerUpdate(data.data.viewers);
          return;
        }
      }
    }
  } catch {
    // Fall through to v2 channel endpoint
  }

  if (intentionalClose || sessionId !== kickSessionId) return;

  try {
    const { status, data } = await httpsGetJson<KickChannelResponse>(
      `https://kick.com/api/v2/channels/${encodeURIComponent(slug)}`
    );
    if (intentionalClose || sessionId !== kickSessionId) return;
    if (status >= 200 && status < 300 && data) {
      if (typeof data.livestream?.id === 'number' && data.livestream.id > 0) {
        currentLivestreamId = String(data.livestream.id);
      } else if (data.livestream === null) {
        currentLivestreamId = '';
      }
      const rawViewers = data.livestream?.viewer_count ?? data.livestream?.viewers;
      const isLive = data.livestream ? data.livestream.is_live !== false : false;
      const viewerCount =
        isLive && typeof rawViewers === 'number' && Number.isFinite(rawViewers) ? rawViewers : null;
      applyKickViewerUpdate(viewerCount);
    }
  } catch {
    // Ignore transient stats polling failures
  }
}

async function negotiateKickPusherUrl(channelId?: string): Promise<string> {
  const endpoints = channelId
    ? [
        `https://web.kick.com/api/v1/realtime/channels/${encodeURIComponent(channelId)}/chat/connection`,
        'https://web.kick.com/api/v1/realtime/connection',
      ]
    : ['https://web.kick.com/api/v1/realtime/connection'];

  for (const endpoint of endpoints) {
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        },
        body: JSON.stringify({
          client: {
            id: crypto.randomUUID(),
            type: 'web',
          },
          capabilities: {
            accepted_providers: [{ provider: 'pusher' }],
          },
        }),
        signal: AbortSignal.timeout(8000),
      });

      if (!response.ok) continue;

      const json = (await response.json()) as {
        data?: {
          connections?: Array<{
            provider?: string;
            credentials?: { app_key?: string; cluster?: string };
          }>;
        };
      };

      const pusherConn = json?.data?.connections?.find((c) => c.provider === 'pusher');
      const appKey = pusherConn?.credentials?.app_key;
      const cluster = pusherConn?.credentials?.cluster || 'us2';

      if (appKey && /^[a-zA-Z0-9_-]{8,64}$/.test(appKey) && /^[a-zA-Z0-9-]{2,20}$/.test(cluster)) {
        return `wss://ws-${cluster}.pusher.com/app/${appKey}?protocol=7&client=js&version=8.4.0-rc2&flash=false`;
      }
    } catch {
      // try next negotiation endpoint
    }
  }

  throw new Error('Kick gerçek zamanlı sohbet anahtarı alınamadı.');
}

function parseKickSegments(content: string): { text: string; segments: MessageSegment[] } {
  const segments: MessageSegment[] = [];
  let lastIndex = 0;
  let plainParts: string[] = [];

  EMOTE_PATTERN.lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = EMOTE_PATTERN.exec(content)) !== null) {
    if (match.index > lastIndex) {
      const slice = content.slice(lastIndex, match.index);
      segments.push({ type: 'text', value: slice });
      plainParts.push(slice);
    }

    const emoteId = match[1];
    const emoteName = match[2];
    if (/^\d+$/.test(emoteId)) {
      segments.push({
        type: 'emote',
        id: emoteId,
        name: emoteName,
        url: `https://files.kick.com/emotes/${emoteId}/fullsize`,
      });
      plainParts.push(`:${emoteName}:`);
    }

    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < content.length) {
    const tail = content.slice(lastIndex);
    segments.push({ type: 'text', value: tail });
    plainParts.push(tail);
  }

  if (segments.length === 0) {
    segments.push({ type: 'text', value: content });
    plainParts = [content];
  }

  return {
    text: plainParts.join('').trim(),
    segments,
  };
}

function mapKickBadges(
  rawBadges: Array<{ type?: string; text?: string; count?: number }> | undefined
): ChatBadge[] {
  if (!Array.isArray(rawBadges)) return [];

  return rawBadges
    .slice(0, 4)
    .map((badge): ChatBadge => {
      const type = String(badge.type || '').toLowerCase();
      let label = String(badge.text || type).trim();
      let imageUrl: string | undefined;
      if (type === 'broadcaster') label = 'Yayıncı';
      else if (type === 'moderator') label = 'Mod';
      else if (type === 'vip') label = 'VIP';
      else if (type === 'founder') label = 'Kurucu';
      else if (type === 'sub_gifter' || type === 'sub_gifter_tier' || type === 'gift') {
        label = badge.count ? `${badge.count} Hediye Abonelik` : 'Sub Gifter';
      } else if (type === 'og') label = 'OG';
      else if (type === 'verified') label = 'Doğrulanmış';
      else if (type === 'staff') label = 'Yetkili';
      else if (type === 'sidekick') label = 'Sidekick';
      else if (type === 'subscriber') {
        const months = Math.max(1, Number(badge.count || 1));
        label = badge.count ? `Abone ${badge.count}a` : 'Abone';
        imageUrl = resolveSubscriberBadgeUrl(months);
      }
      return imageUrl ? { type, label, imageUrl } : { type, label };
    })
    .filter((b) => b.label.length > 0);
}

function cleanupSocket(): void {
  if (pingTimer) {
    clearInterval(pingTimer);
    pingTimer = null;
  }
  if (statsPollTimer) {
    clearInterval(statsPollTimer);
    statsPollTimer = null;
  }
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  if (activeSocket) {
    try {
      activeSocket.removeAllListeners();
      activeSocket.close();
    } catch {
      // ignore close errors
    }
    activeSocket = null;
  }
}

async function openPusherSocket(
  chatroomId: string,
  displayTarget: string,
  sessionId: number,
  channelId?: string,
  slugForStats?: string
): Promise<void> {
  cleanupSocket();
  intentionalClose = false;

  const pusherUrl = await negotiateKickPusherUrl(channelId);
  if (intentionalClose || sessionId !== kickSessionId) return;

  const ws = new WebSocket(pusherUrl);
  activeSocket = ws;

  ws.on('open', () => {
    reconnectAttempt = 0;
    pingTimer = setInterval(() => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ event: 'pusher:ping', data: {} }));
      }
    }, 30000);

    if ((slugForStats && !slugForStats.startsWith('chatroom-')) || currentLivestreamId) {
      void refreshKickViewerCount(slugForStats || '', sessionId);
      statsPollTimer = setInterval(() => {
        void refreshKickViewerCount(slugForStats || '', sessionId);
      }, 5000);
    }
  });

  ws.on('message', (raw) => {
    try {
      const envelope = JSON.parse(raw.toString()) as {
        event?: string;
        channel?: string;
        data?: unknown;
      };

      if (envelope.event === 'pusher:connection_established') {
        ws.send(
          JSON.stringify({
            event: 'pusher:subscribe',
            data: {
              auth: '',
              channel: `chatrooms.${chatroomId}.v2`,
            },
          })
        );
        return;
      }

      if (envelope.event === 'pusher_internal:subscription_succeeded') {
        hubState.updateConnection('kick', {
          status: 'connected',
          target: displayTarget,
          chatroomId,
          error: undefined,
          requiresChatroomId: false,
        });
        return;
      }

      if (envelope.event === 'pusher:error') {
        const errData = envelope.data as { code?: number; message?: string } | undefined;
        hubState.updateConnection('kick', {
          status: 'error',
          error: errData?.message
            ? `Kick soket hatası (${errData.code ?? 'bilinmiyor'}): ${errData.message}`
            : 'Kick sohbet sunucusu bağlantıyı reddetti.',
        });
        return;
      }

      if (envelope.event === 'pusher:ping') {
        ws.send(JSON.stringify({ event: 'pusher:pong', data: {} }));
        return;
      }

      if (envelope.event === 'App\\Events\\ChatMessageEvent') {
        const inner =
          typeof envelope.data === 'string'
            ? (JSON.parse(envelope.data) as Record<string, unknown>)
            : (envelope.data as Record<string, unknown>);

        const content = String(inner?.content ?? '').trim();
        if (!content) return;

        const sender = (inner?.sender ?? {}) as {
          username?: string;
          identity?: {
            color?: string;
            badges?: Array<{ type?: string; text?: string; count?: number }>;
          };
        };

        const rawColor = String(sender.identity?.color ?? '');
        const authorColor = HEX_COLOR_PATTERN.test(rawColor) ? rawColor : '#53FC18';
        const parsed = parseKickSegments(content);

        const chatMsg: ChatMessage = {
          id: `kick-${String(inner?.id || `${Date.now()}-${Math.random()}`)}`,
          platform: 'kick',
          author: String(sender.username || 'Kick Kullanıcısı'),
          authorColor,
          badges: mapKickBadges(sender.identity?.badges),
          text: parsed.text,
          segments: parsed.segments,
          timestamp: inner?.created_at
            ? Date.parse(String(inner.created_at)) || Date.now()
            : Date.now(),
        };

        hubState.addMessage(chatMsg);
        return;
      }

      if (envelope.event === 'App\\Events\\MessageDeletedEvent') {
        const inner =
          typeof envelope.data === 'string'
            ? (JSON.parse(envelope.data) as { message?: { id?: string } })
            : (envelope.data as { message?: { id?: string } });
        const deletedId = inner?.message?.id;
        if (deletedId) {
          hubState.deleteMessage(`kick-${deletedId}`);
        }
        return;
      }

      if (envelope.event === 'App\\Events\\SubscriptionEvent') {
        const inner =
          typeof envelope.data === 'string'
            ? (JSON.parse(envelope.data) as { username?: string; months?: number })
            : (envelope.data as { username?: string; months?: number });
        const username = String(inner?.username || 'Bir izleyici');
        const months = Number(inner?.months || 1);
        const text = `${months} aylık abonelik başlattı`;
        const subBadgeUrl = resolveSubscriberBadgeUrl(months);
        hubState.addMessage({
          id: `kick-sub-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          platform: 'kick',
          author: username,
          authorColor: '#53FC18',
          badges: [
            subBadgeUrl
              ? { type: 'subscriber', label: `${months}a Abone`, imageUrl: subBadgeUrl }
              : { type: 'subscriber', label: 'Abone' },
          ],
          text,
          segments: [{ type: 'text', value: text }],
          timestamp: Date.now(),
          highlightLabel: 'Yeni Abonelik',
          eventType: 'sub',
        });
        return;
      }

      if (envelope.event === 'App\\Events\\GiftedSubscriptionsEvent') {
        const inner =
          typeof envelope.data === 'string'
            ? (JSON.parse(envelope.data) as {
                id?: string;
                gifter_username?: string;
                gifted_usernames?: string[];
                total?: number;
                is_anonymous?: boolean;
              })
            : (envelope.data as {
                id?: string;
                gifter_username?: string;
                gifted_usernames?: string[];
                total?: number;
                is_anonymous?: boolean;
              });

        const gifter = inner?.is_anonymous
          ? 'Anonim Destekçi'
          : String(inner?.gifter_username || 'Bir izleyici');
        const count =
          typeof inner?.total === 'number'
            ? inner.total
            : Array.isArray(inner?.gifted_usernames)
              ? inner.gifted_usernames.length
              : 1;
        const recipients = Array.isArray(inner?.gifted_usernames)
          ? inner.gifted_usernames.slice(0, 3).join(', ')
          : '';
        const text = recipients
          ? `${count} adet abonelik hediye etti (${recipients}${count > 3 ? '…' : ''})`
          : `${count} adet abonelik hediye etti`;

        hubState.addMessage({
          id: `kick-gift-${String(inner?.id || `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`)}`,
          platform: 'kick',
          author: gifter,
          authorColor: '#53FC18',
          badges: [{ type: 'gift', label: 'Hediye' }],
          text,
          segments: [{ type: 'text', value: text }],
          timestamp: Date.now(),
          highlightLabel: `${count} Hediye Abonelik`,
          eventType: 'gift',
        });
      }
    } catch {
      // Ignore malformed Pusher frames
    }
  });

  ws.on('error', () => {
    hubState.updateConnection('kick', {
      status: 'error',
      error: 'Kick sohbet sunucusuyla bağlantı hatası oluştu.',
    });
  });

  ws.on('close', () => {
    if (pingTimer) {
      clearInterval(pingTimer);
      pingTimer = null;
    }
    if (statsPollTimer) {
      clearInterval(statsPollTimer);
      statsPollTimer = null;
    }

    if (intentionalClose || !currentChatroomId) {
      return;
    }

    reconnectAttempt += 1;
    if (reconnectAttempt > 5) {
      hubState.updateConnection('kick', {
        status: 'error',
        error: 'Kick sohbet bağlantısı kurulamadı. Kanal adını veya Chatroom ID’yi kontrol edin.',
      });
      return;
    }

    const delayMs = Math.min(15000, 1500 * reconnectAttempt);
    hubState.updateConnection('kick', {
      status: 'connecting',
      error: `Bağlantı koptu, ${Math.round(delayMs / 1000)}s içinde yeniden deneniyor...`,
    });

    reconnectTimer = setTimeout(() => {
      if (!intentionalClose && currentChatroomId && sessionId === kickSessionId) {
        void openPusherSocket(
          currentChatroomId,
          currentSlug || `Chatroom #${currentChatroomId}`,
          sessionId,
          currentChannelId || undefined,
          currentSlug
        ).catch((err) => {
          if (sessionId !== kickSessionId) return;
          hubState.updateConnection('kick', {
            status: 'error',
            error: err instanceof Error ? err.message : 'Kick yeniden bağlanma başarısız.',
          });
        });
      }
    }, delayMs);
  });
}

export async function connectKick(targetInput: string, manualChatroomId?: string): Promise<void> {
  disconnectKick(false);
  const mySession = ++kickSessionId;

  const explicitChatroom = manualChatroomId?.trim().replace(/\D/g, '') || '';
  const parsed = targetInput.trim()
    ? parseKickTarget(targetInput)
    : explicitChatroom
      ? { slug: `chatroom-${explicitChatroom}`, chatroomId: explicitChatroom }
      : (() => {
          throw new Error('Lütfen bir Kick kanal adı, URL veya Chatroom ID girin.');
        })();

  const finalChatroomId = explicitChatroom || parsed.chatroomId;

  hubState.updateConnection('kick', {
    status: 'connecting',
    target: parsed.slug,
    channelTitle: parsed.slug,
    chatroomId: finalChatroomId || undefined,
    viewerCount: null,
    likeCount: null,
    error: undefined,
    requiresChatroomId: false,
  });

  try {
    let chatroomId = finalChatroomId;
    let channelId = '';
    let livestreamId = '';
    let title = parsed.slug;
    let viewerCount: number | null = null;
    let subBadges: Array<{ months: number; url: string }> = [];

    if (!chatroomId) {
      const resolved = await resolveKickChatroom(parsed.slug);
      if (mySession !== kickSessionId) return;
      chatroomId = resolved.chatroomId;
      channelId = resolved.channelId;
      livestreamId = resolved.livestreamId;
      title = resolved.title;
      viewerCount = resolved.viewerCount;
      subBadges = resolved.subBadges;
    } else if (!parsed.slug.startsWith('chatroom-')) {
      try {
        const resolved = await resolveKickChatroom(parsed.slug);
        if (mySession !== kickSessionId) return;
        channelId = resolved.channelId;
        livestreamId = resolved.livestreamId;
        title = resolved.title;
        viewerCount = resolved.viewerCount;
        subBadges = resolved.subBadges;
      } catch {
        // Proceed with manual chatroomId even if channel metadata lookup is blocked
      }
    }

    if (mySession !== kickSessionId) return;
    currentSlug = parsed.slug;
    currentChannelId = channelId;
    currentChatroomId = chatroomId;
    currentLivestreamId = livestreamId;
    currentSubBadges = subBadges;

    hubState.updateConnection('kick', {
      channelTitle: title,
      chatroomId,
      viewerCount,
    });

    await openPusherSocket(chatroomId, title, mySession, channelId || undefined, parsed.slug);
  } catch (err) {
    if (mySession !== kickSessionId) return;
    const typedErr = err as Error & { requiresChatroomId?: boolean };
    hubState.updateConnection('kick', {
      status: 'error',
      error: typedErr.message || 'Kick bağlantısı kurulamadı.',
      requiresChatroomId: Boolean(typedErr.requiresChatroomId),
    });
    throw typedErr;
  }
}

export function disconnectKick(updateState = true): void {
  kickSessionId += 1;
  intentionalClose = true;
  currentSlug = '';
  currentChannelId = '';
  currentChatroomId = '';
  currentLivestreamId = '';
  currentSubBadges = [];
  reconnectAttempt = 0;
  cleanupSocket();

  if (updateState) {
    hubState.updateConnection('kick', {
      status: 'idle',
      target: '',
      channelTitle: undefined,
      chatroomId: undefined,
      viewerCount: null,
      likeCount: null,
      error: undefined,
      requiresChatroomId: false,
    });
  }
}
