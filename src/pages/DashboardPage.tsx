import { type FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Award,
  Check,
  Copy,
  ExternalLink,
  Eye,
  Gift,
  ListPlus,
  MessageSquare,
  MoreVertical,
  Search,
  Send,
  SkipForward,
  ThumbsUp,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { ChatBadges } from '../components/ChatBadges';
import { ChatFeedOverlay } from '../components/ChatFeedOverlay';
import { MessageContent } from '../components/MessageContent';
import { OverlayCard } from '../components/OverlayCard';
import { StatsOverlayWidget } from '../components/StatsOverlayWidget';
import { useHubSocket } from '../hooks/useHubSocket';
import type {
  ChatFilterSettings,
  ChatMessage,
  ChatOverlayAlign,
  ChatOverlayAnimation,
  ChatOverlaySettings,
  ChatOverlayTheme,
  OverlayFontFamily,
  OverlayFontSize,
  OverlayPlatformFilter,
  OverlayPosition,
  OverlaySettings,
  OverlayTheme,
  SoundSettings,
  StatsOverlayPosition,
  StatsOverlaySettings,
  StatsOverlayTheme,
} from '../shared/types';
import { hexToRgba, isQuestionMessage, shouldFilterChatMessage } from '../utils/overlayStyle';
import { playSupportChime, unlockNotificationAudio } from '../utils/soundAlert';

const ACCENT_COLOR_PRESETS = ['#53FC18', '#38BDF8', '#F43F5E', '#A855F7', '#F59E0B'];

type ActiveTab = 'overview' | 'all' | 'kick' | 'youtube' | 'events' | 'preview';
type OverlayConfigTab = 'pinned' | 'feed' | 'stats';
type SortOrder = 'newest-first' | 'newest-last';
type CopyKey =
  | 'pinned'
  | 'feed'
  | 'feed-kick'
  | 'feed-yt'
  | 'stats'
  | 'stats-kick'
  | 'stats-yt';

function formatTime(ts: number): string {
  try {
    return new Intl.DateTimeFormat('tr-TR', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }).format(new Date(ts));
  } catch {
    return '--:--:--';
  }
}

function formatMetric(value: number | null | undefined): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
  return new Intl.NumberFormat('tr-TR').format(value);
}

function getStatusLabel(status: string): string {
  switch (status) {
    case 'connected':
      return 'Bağlı';
    case 'connecting':
      return 'Bağlanıyor';
    case 'error':
      return 'Hata';
    default:
      return 'Bağlı değil';
  }
}

interface UiPrefs {
  activeTab?: ActiveTab;
  overlayConfigTab?: OverlayConfigTab;
  previewChatFilter?: OverlayPlatformFilter;
  previewStatsFilter?: OverlayPlatformFilter;
  sortOrder?: SortOrder;
  questionsOnly?: boolean;
  sidebarCollapsed?: boolean;
  showManualChatroom?: boolean;
  kickInput?: string;
  kickChatroomId?: string;
  ytInput?: string;
}

const UI_PREFS_KEY = 'streamerchathub.ui.v1';

function readUiPrefs(): UiPrefs {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(UI_PREFS_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as UiPrefs;
  } catch {
    return {};
  }
}

export function DashboardPage() {
  const soundSettingsRef = useRef<SoundSettings>({ enabled: true, volume: 45 });
  const { state, socketConnected, loading } = useHubSocket({
    onSupportEvent: () => {
      if (soundSettingsRef.current.enabled) {
        playSupportChime(soundSettingsRef.current.volume);
      }
    },
  });
  soundSettingsRef.current = state.soundSettings;

  const initialPrefs = useMemo(() => readUiPrefs(), []);

  const [activeTab, setActiveTab] = useState<ActiveTab>(() =>
    initialPrefs.activeTab &&
    ['overview', 'all', 'kick', 'youtube', 'events', 'preview'].includes(initialPrefs.activeTab)
      ? initialPrefs.activeTab
      : 'overview'
  );
  const [overlayConfigTab, setOverlayConfigTab] = useState<OverlayConfigTab>(() =>
    initialPrefs.overlayConfigTab &&
    ['pinned', 'feed', 'stats'].includes(initialPrefs.overlayConfigTab)
      ? initialPrefs.overlayConfigTab
      : 'pinned'
  );
  const [previewChatFilter, setPreviewChatFilter] = useState<OverlayPlatformFilter>(() =>
    initialPrefs.previewChatFilter &&
    ['all', 'kick', 'youtube'].includes(initialPrefs.previewChatFilter)
      ? initialPrefs.previewChatFilter
      : 'all'
  );
  const [previewStatsFilter, setPreviewStatsFilter] = useState<OverlayPlatformFilter>(() =>
    initialPrefs.previewStatsFilter &&
    ['all', 'kick', 'youtube'].includes(initialPrefs.previewStatsFilter)
      ? initialPrefs.previewStatsFilter
      : 'all'
  );
  const [sortOrder, setSortOrder] = useState<SortOrder>(() =>
    initialPrefs.sortOrder === 'newest-last' ? 'newest-last' : 'newest-first'
  );
  const [questionsOnly, setQuestionsOnly] = useState<boolean>(() =>
    Boolean(initialPrefs.questionsOnly)
  );
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() =>
    Boolean(initialPrefs.sidebarCollapsed)
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedKey, setCopiedKey] = useState<CopyKey | null>(null);

  // Kick form state
  const [kickInput, setKickInput] = useState(() =>
    typeof initialPrefs.kickInput === 'string' ? initialPrefs.kickInput : ''
  );
  const [kickChatroomId, setKickChatroomId] = useState(() =>
    typeof initialPrefs.kickChatroomId === 'string' ? initialPrefs.kickChatroomId : ''
  );
  const [showManualChatroom, setShowManualChatroom] = useState(() =>
    Boolean(initialPrefs.showManualChatroom)
  );
  const [kickBusy, setKickBusy] = useState(false);
  const [kickFormError, setKickFormError] = useState<string | null>(null);

  // YouTube form state
  const [ytInput, setYtInput] = useState(() =>
    typeof initialPrefs.ytInput === 'string' ? initialPrefs.ytInput : ''
  );
  const [ytBusy, setYtBusy] = useState(false);
  const [ytFormError, setYtFormError] = useState<string | null>(null);

  // Offline OBS test message state
  const [testText, setTestText] = useState('');
  const [testBusy, setTestBusy] = useState(false);

  // Scroll container state
  const feedScrollRef = useRef<HTMLDivElement | null>(null);
  const [userScrolledAway, setUserScrolledAway] = useState(false);
  const targetsHydratedRef = useRef(false);

  const isLocalHost =
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
  const obsBaseUrl =
    isLocalHost && typeof window !== 'undefined'
      ? window.location.origin
      : `http://localhost:${state.localPort || 3000}`;

  const pinnedOverlayUrl = `${obsBaseUrl}/overlay`;
  const chatOverlayUrl = `${obsBaseUrl}/chat-overlay`;
  const chatKickOverlayUrl = `${obsBaseUrl}/chat-overlay/kick`;
  const chatYtOverlayUrl = `${obsBaseUrl}/chat-overlay/youtube`;
  const statsOverlayUrl = `${obsBaseUrl}/stats-overlay`;
  const statsKickOverlayUrl = `${obsBaseUrl}/stats-overlay/kick`;
  const statsYtOverlayUrl = `${obsBaseUrl}/stats-overlay/youtube`;

  useEffect(() => {
    if (loading || targetsHydratedRef.current) return;
    targetsHydratedRef.current = true;
    if (state.savedTargets.kickTarget && !kickInput) {
      setKickInput(state.savedTargets.kickTarget);
    }
    if (state.savedTargets.kickChatroomId && !kickChatroomId) {
      setKickChatroomId(state.savedTargets.kickChatroomId);
    }
    if (state.savedTargets.youtubeTarget && !ytInput) {
      setYtInput(state.savedTargets.youtubeTarget);
    }
  }, [loading, state.savedTargets, kickInput, kickChatroomId, ytInput]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    window.addEventListener('pointerdown', unlockNotificationAudio, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlockNotificationAudio);
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const payload: UiPrefs = {
        activeTab,
        overlayConfigTab,
        previewChatFilter,
        previewStatsFilter,
        sortOrder,
        questionsOnly,
        sidebarCollapsed,
        showManualChatroom,
        kickInput,
        kickChatroomId,
        ytInput,
      };
      window.localStorage.setItem(UI_PREFS_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota or restricted context errors
    }
  }, [
    activeTab,
    overlayConfigTab,
    previewChatFilter,
    previewStatsFilter,
    sortOrder,
    questionsOnly,
    sidebarCollapsed,
    showManualChatroom,
    kickInput,
    kickChatroomId,
    ytInput,
  ]);

  useEffect(() => {
    if (state.connections.kick.requiresChatroomId) {
      setShowManualChatroom(true);
    }
  }, [state.connections.kick.requiresChatroomId]);

  const supportEventsCount = useMemo(
    () => state.messages.filter((m) => Boolean(m.eventType)).length,
    [state.messages]
  );

  const channelHints = useMemo(
    () =>
      [
        state.connections.kick.target,
        state.connections.kick.channelTitle ?? '',
        kickInput,
        state.connections.youtube.channelTitle ?? '',
      ].filter((s) => Boolean(s && s.trim())),
    [
      state.connections.kick.target,
      state.connections.kick.channelTitle,
      kickInput,
      state.connections.youtube.channelTitle,
    ]
  );

  const queuedIdSet = useMemo(
    () => new Set(state.pinnedQueue.map((m) => m.id)),
    [state.pinnedQueue]
  );

  const filteredMessages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = state.messages.filter((msg) => {
      if (activeTab === 'kick' && msg.platform !== 'kick') return false;
      if (activeTab === 'youtube' && msg.platform !== 'youtube') return false;
      if (activeTab === 'events' && !msg.eventType) return false;
      if (
        state.chatFilterSettings.applyFilterToDashboard &&
        shouldFilterChatMessage(msg, state.chatFilterSettings)
      ) {
        return false;
      }
      if (questionsOnly && !isQuestionMessage(msg, channelHints)) return false;
      if (!q) return true;
      return (
        msg.author.toLowerCase().includes(q) || msg.text.toLowerCase().includes(q)
      );
    });
    return sortOrder === 'newest-first' ? [...list].reverse() : list;
  }, [
    state.messages,
    activeTab,
    searchQuery,
    sortOrder,
    state.chatFilterSettings,
    questionsOnly,
    channelHints,
  ]);

  const overviewChatMessages = useMemo(
    () => filteredMessages.filter((msg) => !msg.eventType),
    [filteredMessages]
  );

  const paidAndGiftMessages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = state.messages.filter((msg) => {
      if (msg.eventType !== 'superchat' && msg.eventType !== 'gift') return false;
      if (!q) return true;
      return msg.author.toLowerCase().includes(q) || msg.text.toLowerCase().includes(q);
    });
    return sortOrder === 'newest-first' ? [...list].reverse() : list;
  }, [state.messages, searchQuery, sortOrder]);

  const subAndMembershipMessages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = state.messages.filter((msg) => {
      if (msg.eventType !== 'sub' && msg.eventType !== 'membership') return false;
      if (!q) return true;
      return msg.author.toLowerCase().includes(q) || msg.text.toLowerCase().includes(q);
    });
    return sortOrder === 'newest-first' ? [...list].reverse() : list;
  }, [state.messages, searchQuery, sortOrder]);

  const handleFeedScroll = () => {
    const el = feedScrollRef.current;
    if (!el) return;
    if (sortOrder === 'newest-first') {
      setUserScrolledAway(el.scrollTop > 36);
    } else {
      const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
      setUserScrolledAway(distanceFromBottom > 36);
    }
  };

  useEffect(() => {
    const el = feedScrollRef.current;
    if (!el || activeTab === 'preview' || userScrolledAway) return;
    if (sortOrder === 'newest-first') {
      el.scrollTop = 0;
    } else {
      el.scrollTop = el.scrollHeight;
    }
  }, [filteredMessages.length, sortOrder, activeTab, userScrolledAway]);

  const jumpToNewest = () => {
    const el = feedScrollRef.current;
    if (!el) return;
    setUserScrolledAway(false);
    el.scrollTo({
      top: sortOrder === 'newest-first' ? 0 : el.scrollHeight,
      behavior: 'smooth',
    });
  };

  const urlByKey: Record<CopyKey, string> = {
    pinned: pinnedOverlayUrl,
    feed: chatOverlayUrl,
    'feed-kick': chatKickOverlayUrl,
    'feed-yt': chatYtOverlayUrl,
    stats: statsOverlayUrl,
    'stats-kick': statsKickOverlayUrl,
    'stats-yt': statsYtOverlayUrl,
  };

  const handleCopyUrl = async (which: CopyKey) => {
    const targetUrl = urlByKey[which];
    let copied = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(targetUrl);
        copied = true;
      }
    } catch {
      copied = false;
    }

    if (!copied && typeof document !== 'undefined') {
      try {
        const textarea = document.createElement('textarea');
        textarea.value = targetUrl;
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        copied = document.execCommand('copy');
        document.body.removeChild(textarea);
      } catch {
        copied = false;
      }
    }

    if (copied) {
      setCopiedKey(which);
      window.setTimeout(() => setCopiedKey(null), 2000);
    }
  };

  const handleConnectKick = async (e: FormEvent) => {
    e.preventDefault();
    setKickFormError(null);
    setKickBusy(true);
    try {
      const res = await fetch('/api/connect/kick', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          target: kickInput,
          chatroomId: showManualChatroom ? kickChatroomId : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setKickFormError(data.error || 'Kick bağlantısı başarısız.');
        if (data.requiresChatroomId) {
          setShowManualChatroom(true);
        }
      }
    } catch {
      setKickFormError('Sunucuya erişilemedi.');
    } finally {
      setKickBusy(false);
    }
  };

  const handleDisconnectKick = async () => {
    setKickFormError(null);
    setKickBusy(true);
    try {
      await fetch('/api/disconnect/kick', { method: 'POST' });
    } finally {
      setKickBusy(false);
    }
  };

  const handleConnectYouTube = async (e: FormEvent) => {
    e.preventDefault();
    setYtFormError(null);
    setYtBusy(true);
    try {
      const res = await fetch('/api/connect/youtube', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target: ytInput }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setYtFormError(data.error || 'YouTube bağlantısı başarısız.');
      }
    } catch {
      setYtFormError('Sunucuya erişilemedi.');
    } finally {
      setYtBusy(false);
    }
  };

  const handleDisconnectYouTube = async () => {
    setYtFormError(null);
    setYtBusy(true);
    try {
      await fetch('/api/disconnect/youtube', { method: 'POST' });
    } finally {
      setYtBusy(false);
    }
  };

  const handleTogglePin = async (msg: ChatMessage) => {
    try {
      if (state.pinnedMessage?.id === msg.id) {
        await fetch('/api/overlay/clear', { method: 'POST' });
      } else {
        await fetch('/api/overlay/pin', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ messageId: msg.id }),
        });
      }
    } catch {
      // Ignore transient network errors
    }
  };

  const handleClearOverlay = async () => {
    try {
      await fetch('/api/overlay/clear', { method: 'POST' });
    } catch {
      // Ignore transient network errors
    }
  };

  const handleClearMessages = async () => {
    try {
      await fetch('/api/messages/clear', { method: 'POST' });
    } catch {
      // Ignore transient network errors
    }
  };

  const handleUpdateOverlaySettings = async (patch: Partial<OverlaySettings>) => {
    try {
      await fetch('/api/overlay/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
    } catch {
      // Ignore transient network errors
    }
  };

  const handleUpdateChatOverlaySettings = async (patch: Partial<ChatOverlaySettings>) => {
    try {
      await fetch('/api/chat-overlay/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
    } catch {
      // Ignore transient network errors
    }
  };

  const handleUpdateStatsOverlaySettings = async (patch: Partial<StatsOverlaySettings>) => {
    try {
      await fetch('/api/stats-overlay/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
    } catch {
      // Ignore transient network errors
    }
  };

  const handleUpdateChatFilterSettings = async (patch: Partial<ChatFilterSettings>) => {
    try {
      await fetch('/api/chat-filter/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
    } catch {
      // Ignore transient network errors
    }
  };

  const handleUpdateSoundSettings = async (patch: Partial<SoundSettings>) => {
    try {
      await fetch('/api/sound/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
    } catch {
      // Ignore transient network errors
    }
  };

  const handleAddToQueue = async (msg: ChatMessage) => {
    try {
      await fetch('/api/overlay/queue/add', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messageId: msg.id }),
      });
    } catch {
      // Ignore transient network errors
    }
  };

  const handleRemoveFromQueue = async (messageId: string) => {
    try {
      await fetch('/api/overlay/queue/remove', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messageId }),
      });
    } catch {
      // Ignore transient network errors
    }
  };

  const handleClearQueue = async () => {
    try {
      await fetch('/api/overlay/queue/clear', { method: 'POST' });
    } catch {
      // Ignore transient network errors
    }
  };

  const handleNextQueued = async () => {
    try {
      await fetch('/api/overlay/queue/next', { method: 'POST' });
    } catch {
      // Ignore transient network errors
    }
  };

  const handleSendTestMessage = async (e: FormEvent) => {
    e.preventDefault();
    setTestBusy(true);
    try {
      await fetch('/api/test-message', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          platform: activeTab === 'youtube' ? 'youtube' : 'kick',
          text: testText.trim() || undefined,
          eventType: activeTab === 'events' ? 'sub' : undefined,
          pin: true,
        }),
      });
      setTestText('');
    } finally {
      setTestBusy(false);
    }
  };

  const kickConn = state.connections.kick;
  const ytConn = state.connections.youtube;
  const safeSlugForLink = kickInput.trim().replace(/^@/, '').replace(/[^a-zA-Z0-9_-]/g, '');

  const hasLiveViewers =
    typeof kickConn.viewerCount === 'number' || typeof ytConn.viewerCount === 'number';
  const totalViewers = hasLiveViewers
    ? (kickConn.viewerCount ?? 0) + (ytConn.viewerCount ?? 0)
    : null;
  const ytLikes = ytConn.likeCount ?? null;
  const isYouTubeActive =
    ytConn.status === 'connected' ||
    ytConn.status === 'connecting' ||
    typeof ytLikes === 'number';

  const renderAccentPicker = (value: string, onChange: (hex: string) => void) => (
    <div className="space-y-1.5 text-xs">
      <div className="flex items-center justify-between text-slate-400">
        <span>Vurgu Rengi</span>
        <span className="font-mono tabular-nums text-slate-300 uppercase">{value}</span>
      </div>
      <div className="flex items-center gap-2">
        <div className="flex items-center gap-1.5">
          {ACCENT_COLOR_PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => onChange(preset)}
              title={preset}
              aria-label={`Renk ${preset}`}
              className={`w-5 h-5 rounded-md border transition-transform ${
                value.toLowerCase() === preset.toLowerCase()
                  ? 'border-white scale-110'
                  : 'border-white/20 hover:scale-105'
              }`}
              style={{ backgroundColor: preset }}
            />
          ))}
        </div>
        <label className="ml-auto inline-flex items-center gap-1.5 cursor-pointer text-[11px] text-slate-400 hover:text-slate-200">
          <span>Özel</span>
          <input
            type="color"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            aria-label="Özel vurgu rengi seç"
            className="w-7 h-6 rounded border border-white/15 bg-transparent cursor-pointer p-0"
          />
        </label>
      </div>
    </div>
  );

  const renderOverlayLinkRow = (
    label: string,
    path: string,
    fullUrl: string,
    copyId: CopyKey,
    accentClass = 'text-slate-400'
  ) => (
    <div className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-[#141922] border border-white/[0.08]">
      <div className="min-w-0">
        <div className={`text-[11px] font-medium ${accentClass}`}>{label}</div>
        <div className="text-xs font-mono text-slate-200 truncate">{fullUrl}</div>
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={() => handleCopyUrl(copyId)}
          title="Linki Kopyala"
          className="p-1.5 rounded-md bg-white/10 text-slate-200 hover:bg-white/15"
        >
          {copiedKey === copyId ? (
            <Check className="w-3.5 h-3.5 text-[#53FC18]" />
          ) : (
            <Copy className="w-3.5 h-3.5" />
          )}
        </button>
        {isLocalHost ? (
          <a
            href={path}
            target="_blank"
            rel="noopener noreferrer"
            title="Yeni sekmede aç"
            className="p-1.5 rounded-md bg-white/10 text-slate-200 hover:bg-white/15"
          >
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        ) : (
          <button
            type="button"
            onClick={() => setActiveTab('preview')}
            title="OBS Önizlemede Gör"
            className="p-1.5 rounded-md bg-white/10 text-slate-200 hover:bg-white/15"
          >
            <ExternalLink className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen lg:h-screen lg:overflow-hidden bg-[#090B0E] text-slate-100 flex flex-col">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="h-16 px-6 border-b border-white/[0.08] bg-[#0C0F14] flex items-center justify-between gap-8 shrink-0">
        {/* Zone 1: Single text element wordmark */}
        <a
          href="/"
          className="text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0"
        >
          StreamerChatHub
        </a>

        {/* Zone 2: Clean single-line text navigation links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
          {(
            [
              { id: 'overview', label: 'Genel' },
              { id: 'all', label: 'Tüm Sohbet' },
              { id: 'kick', label: 'Kick' },
              { id: 'youtube', label: 'YouTube' },
              {
                id: 'events',
                label:
                  supportEventsCount > 0 ? `Etkinlikler (${supportEventsCount})` : 'Etkinlikler',
              },
              { id: 'preview', label: 'OBS Önizleme' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#53FC18]/60 ${
                activeTab === tab.id
                  ? 'border-[#53FC18] text-white'
                  : 'border-transparent text-slate-400 hover:text-slate-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => handleCopyUrl('pinned')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold bg-[#53FC18] text-slate-950 hover:bg-[#46db14] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            {copiedKey === 'pinned' ? (
              <Check className="w-3.5 h-3.5" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            {copiedKey === 'pinned' ? 'Soru Overlay Kopyalandı' : 'Soru Overlay Linki'}
          </button>
        </div>
      </header>

      {/* Main Studio Workspace */}
      <div
        className={`flex-1 grid grid-cols-1 min-h-0 ${
          sidebarCollapsed ? 'lg:grid-cols-[1fr]' : 'lg:grid-cols-[360px_1fr]'
        }`}
      >
        {/* Left Control Rail */}
        {!sidebarCollapsed && (
          <aside className="border-b lg:border-b-0 lg:border-r border-white/[0.08] bg-[#0D1016] p-5 flex flex-col gap-5 lg:overflow-y-auto min-h-0">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/[0.06]">
              <span className="text-xs font-medium text-slate-400">Bağlantılar ve OBS Ayarları</span>
              <button
                type="button"
                onClick={() => setSidebarCollapsed(true)}
                title="Sol paneli gizle"
                aria-label="Sol paneli gizle"
                className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
              >
                <MoreVertical className="w-4 h-4" />
              </button>
            </div>

            {/* Kick Connection Panel */}
            <section className="space-y-3">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-sm font-semibold text-white">Kick Bağlantısı</h2>
              <span
                className={`text-xs font-mono tabular-nums ${
                  kickConn.status === 'connected'
                    ? 'text-[#53FC18]'
                    : kickConn.status === 'error'
                      ? 'text-red-400'
                      : 'text-slate-400'
                }`}
              >
                {getStatusLabel(kickConn.status)} · {kickConn.messageCount} mesaj
              </span>
            </div>

            <form onSubmit={handleConnectKick} className="space-y-2.5">
              <input
                type="text"
                value={kickInput}
                onChange={(e) => setKickInput(e.target.value)}
                placeholder="Kanal adı (ör. elraenn) veya kick.com/..."
                aria-label="Kick kanal adı veya URL"
                className="w-full px-3 py-2 text-sm rounded-lg bg-[#141922] border border-white/10 text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-[#53FC18]/60"
              />

              {showManualChatroom && (
                <div className="space-y-1.5">
                  <input
                    type="text"
                    value={kickChatroomId}
                    onChange={(e) => setKickChatroomId(e.target.value)}
                    placeholder="Chatroom ID (ör. 31118945)"
                    aria-label="Kick Chatroom ID"
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg bg-[#141922] border border-white/10 text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-[#53FC18]/60"
                  />
                  {safeSlugForLink && (
                    <a
                      href={`https://kick.com/api/v2/channels/${safeSlugForLink}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-slate-200 underline underline-offset-2"
                    >
                      Tarayıcıda chatroom ID bul
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              )}

              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setShowManualChatroom((v) => !v)}
                  className="text-xs text-slate-400 hover:text-slate-200 transition-colors"
                >
                  {showManualChatroom ? 'Chatroom ID alanını gizle' : 'Chatroom ID ile bağlan'}
                </button>

                <div className="flex items-center gap-2">
                  {kickConn.status === 'connected' || kickConn.status === 'connecting' ? (
                    <button
                      type="button"
                      onClick={handleDisconnectKick}
                      disabled={kickBusy}
                      className="px-3.5 py-2 rounded-lg text-xs font-medium bg-white/10 text-slate-200 hover:bg-white/15 transition-colors whitespace-nowrap"
                    >
                      Bağlantıyı Kes
                    </button>
                  ) : (
                    <button
                      type="submit"
                      disabled={kickBusy || (!kickInput.trim() && !kickChatroomId.trim())}
                      className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-500 disabled:opacity-40 transition-colors whitespace-nowrap"
                    >
                      {kickBusy ? 'Bağlanıyor...' : 'Bağlan'}
                    </button>
                  )}
                </div>
              </div>
            </form>

            {(kickFormError || kickConn.error) && (
              <p className="text-xs text-red-400 leading-relaxed">
                {kickFormError || kickConn.error}
              </p>
            )}
          </section>

          <hr className="border-white/[0.06]" />

          {/* YouTube Connection Panel */}
          <section className="space-y-3">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-sm font-semibold text-white">YouTube Bağlantısı</h2>
              <span
                className={`text-xs font-mono tabular-nums ${
                  ytConn.status === 'connected'
                    ? 'text-red-400'
                    : ytConn.status === 'error'
                      ? 'text-red-400'
                      : 'text-slate-400'
                }`}
              >
                {getStatusLabel(ytConn.status)} · {ytConn.messageCount} mesaj
              </span>
            </div>

            <form onSubmit={handleConnectYouTube} className="space-y-2.5">
              <input
                type="text"
                value={ytInput}
                onChange={(e) => setYtInput(e.target.value)}
                placeholder="Canlı yayın URL veya Video ID"
                aria-label="YouTube canlı yayın URL veya Video ID"
                className="w-full px-3 py-2 text-sm rounded-lg bg-[#141922] border border-white/10 text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-red-400/60"
              />

              <div className="flex items-center justify-end gap-2">
                {ytConn.status === 'connected' || ytConn.status === 'connecting' ? (
                  <button
                    type="button"
                    onClick={handleDisconnectYouTube}
                    disabled={ytBusy}
                    className="px-3.5 py-2 rounded-lg text-xs font-medium bg-white/10 text-slate-200 hover:bg-white/15 transition-colors whitespace-nowrap"
                  >
                    Bağlantıyı Kes
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={ytBusy || !ytInput.trim()}
                    className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-red-600 text-white hover:bg-red-500 disabled:opacity-40 transition-colors whitespace-nowrap"
                  >
                    {ytBusy ? 'Bağlanıyor...' : 'Bağlan'}
                  </button>
                )}
              </div>
            </form>

            {(ytFormError || ytConn.error) && (
              <p className="text-xs text-red-400 leading-relaxed">
                {ytFormError || ytConn.error}
              </p>
            )}
          </section>

          <hr className="border-white/[0.06]" />

          {/* OBS Overlays Control */}
          <section className="space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-white">OBS Overlay Ayarları</h2>
            </div>

            {/* Segmented Control for the 3 Overlays */}
            <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#141922] border border-white/[0.06]">
              <button
                type="button"
                onClick={() => setOverlayConfigTab('pinned')}
                className={`px-2 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  overlayConfigTab === 'pinned'
                    ? 'bg-white/10 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Soru Kartı
              </button>
              <button
                type="button"
                onClick={() => setOverlayConfigTab('feed')}
                className={`px-2 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  overlayConfigTab === 'feed'
                    ? 'bg-white/10 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Kayan Sohbet
              </button>
              <button
                type="button"
                onClick={() => setOverlayConfigTab('stats')}
                className={`px-2 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  overlayConfigTab === 'stats'
                    ? 'bg-white/10 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                İstatistik
              </button>
            </div>

            {overlayConfigTab === 'pinned' && (
              <div className="space-y-3.5">
                <div className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-[#141922] border border-white/[0.08]">
                  <div className="min-w-0">
                    <div className="text-[11px] text-slate-400">Seçili Soru Overlay (/overlay)</div>
                    <div className="text-xs font-mono text-slate-200 truncate">
                      {pinnedOverlayUrl}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleCopyUrl('pinned')}
                      title="Linki Kopyala"
                      className="p-1.5 rounded-md bg-white/10 text-slate-200 hover:bg-white/15"
                    >
                      {copiedKey === 'pinned' ? (
                        <Check className="w-3.5 h-3.5 text-[#53FC18]" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                    {isLocalHost ? (
                      <a
                        href="/overlay"
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Yeni sekmede aç"
                        className="p-1.5 rounded-md bg-white/10 text-slate-200 hover:bg-white/15"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setActiveTab('preview')}
                        title="OBS Önizlemede Gör"
                        className="p-1.5 rounded-md bg-white/10 text-slate-200 hover:bg-white/15"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Active Pinned State */}
                <div className="p-3 rounded-lg bg-[#141922] border border-white/[0.08] space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-slate-400">Ekrandaki Seçili Mesaj</span>
                    {state.pinnedMessage && (
                      <button
                        type="button"
                        onClick={handleClearOverlay}
                        className="inline-flex items-center gap-1 text-xs text-red-400 hover:text-red-300 transition-colors"
                      >
                        <X className="w-3.5 h-3.5" />
                        Kaldır
                      </button>
                    )}
                  </div>

                  {state.pinnedMessage ? (
                    <div className="text-xs text-slate-200 space-y-1">
                      <div className="font-semibold" style={{ color: state.pinnedMessage.authorColor }}>
                        {state.pinnedMessage.author}
                      </div>
                      <p className="text-slate-300 line-clamp-2">{state.pinnedMessage.text}</p>
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500">
                      Cevaplayacağın soruyu göstermek için sohbetten bir mesaja tıkla.
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <label className="space-y-1">
                    <span className="block text-slate-400">Konum</span>
                    <select
                      value={state.overlaySettings.position}
                      onChange={(e) =>
                        handleUpdateOverlaySettings({
                          position: e.target.value as OverlayPosition,
                        })
                      }
                      className="w-full px-2.5 py-2 rounded-lg bg-[#141922] border border-white/10 text-slate-200 focus:outline-none"
                    >
                      <option value="bottom-left">Sol Alt</option>
                      <option value="bottom-center">Orta Alt</option>
                      <option value="top-left">Sol Üst</option>
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="block text-slate-400">Tema</span>
                    <select
                      value={state.overlaySettings.theme}
                      onChange={(e) =>
                        handleUpdateOverlaySettings({
                          theme: e.target.value as OverlayTheme,
                        })
                      }
                      className="w-full px-2.5 py-2 rounded-lg bg-[#141922] border border-white/10 text-slate-200 focus:outline-none"
                    >
                      <option value="studio-dark">Stüdyo Koyu</option>
                      <option value="kick-emerald">Kick Yeşili</option>
                      <option value="clean-light">Açık Tema</option>
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="block text-slate-400">Yazı Boyutu</span>
                    <select
                      value={state.overlaySettings.fontSize}
                      onChange={(e) =>
                        handleUpdateOverlaySettings({
                          fontSize: e.target.value as OverlayFontSize,
                        })
                      }
                      className="w-full px-2.5 py-2 rounded-lg bg-[#141922] border border-white/10 text-slate-200 focus:outline-none"
                    >
                      <option value="xs">Çok Küçük</option>
                      <option value="sm">Küçük</option>
                      <option value="md">Orta</option>
                      <option value="lg">Büyük</option>
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="block text-slate-400">Otomatik Gizle</span>
                    <select
                      value={state.overlaySettings.autoHideSeconds}
                      onChange={(e) =>
                        handleUpdateOverlaySettings({
                          autoHideSeconds: Number(e.target.value),
                        })
                      }
                      className="w-full px-2.5 py-2 rounded-lg bg-[#141922] border border-white/10 text-slate-200 focus:outline-none"
                    >
                      <option value={0}>Manuel kaldır</option>
                      <option value={10}>10 saniye</option>
                      <option value={15}>15 saniye</option>
                      <option value={30}>30 saniye</option>
                    </select>
                  </label>

                  <label className="space-y-1 col-span-2">
                    <span className="block text-slate-400">Yazı Tipi</span>
                    <select
                      value={state.overlaySettings.fontFamily}
                      onChange={(e) =>
                        handleUpdateOverlaySettings({
                          fontFamily: e.target.value as OverlayFontFamily,
                        })
                      }
                      className="w-full px-2.5 py-2 rounded-lg bg-[#141922] border border-white/10 text-slate-200 focus:outline-none"
                    >
                      <option value="plus-jakarta">Plus Jakarta</option>
                      <option value="inter">Inter</option>
                      <option value="jetbrains-mono">JetBrains Mono</option>
                      <option value="system">Sistem</option>
                    </select>
                  </label>
                </div>

                <label className="block space-y-1.5 text-xs">
                  <div className="flex items-center justify-between text-slate-400">
                    <span>Kart Maks. Genişlik</span>
                    <span className="font-mono tabular-nums text-slate-200">
                      {state.overlaySettings.maxWidth}px
                    </span>
                  </div>
                  <input
                    type="range"
                    min={260}
                    max={640}
                    step={20}
                    value={state.overlaySettings.maxWidth}
                    onChange={(e) =>
                      handleUpdateOverlaySettings({ maxWidth: Number(e.target.value) })
                    }
                    className="w-full accent-[#53FC18] cursor-pointer"
                  />
                </label>

                <label className="block space-y-1.5 text-xs">
                  <div className="flex items-center justify-between text-slate-400">
                    <span>Arka Plan Opaklığı</span>
                    <span className="font-mono tabular-nums text-slate-200">
                      %{state.overlaySettings.bgOpacity}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={2}
                    value={state.overlaySettings.bgOpacity}
                    onChange={(e) =>
                      handleUpdateOverlaySettings({ bgOpacity: Number(e.target.value) })
                    }
                    className="w-full accent-[#53FC18] cursor-pointer"
                  />
                </label>

                {renderAccentPicker(state.overlaySettings.accentColor, (accentColor) =>
                  handleUpdateOverlaySettings({ accentColor })
                )}

                <div className="flex items-center gap-4 text-xs text-slate-300">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={state.overlaySettings.showPlatform}
                      onChange={(e) =>
                        handleUpdateOverlaySettings({ showPlatform: e.target.checked })
                      }
                      className="accent-[#53FC18]"
                    />
                    Platform etiketi
                  </label>

                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={state.overlaySettings.showBadges}
                      onChange={(e) =>
                        handleUpdateOverlaySettings({ showBadges: e.target.checked })
                      }
                      className="accent-[#53FC18]"
                    />
                    Rozetler
                  </label>
                </div>

                {/* Soru Kuyruğu */}
                <div className="p-3 rounded-lg bg-[#141922] border border-white/[0.08] space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-200">
                      Soru Kuyruğu ({state.pinnedQueue.length})
                    </span>
                    <div className="flex items-center gap-1.5">
                      {state.pinnedQueue.length > 0 && (
                        <button
                          type="button"
                          onClick={handleClearQueue}
                          className="text-[11px] text-slate-400 hover:text-slate-200 px-1.5 py-1"
                        >
                          Temizle
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={handleNextQueued}
                        disabled={state.pinnedQueue.length === 0 && !state.pinnedMessage}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-[#53FC18]/15 text-[#53FC18] hover:bg-[#53FC18]/25 disabled:opacity-40 transition-colors"
                      >
                        <SkipForward className="w-3 h-3" />
                        Sonraki Soru
                      </button>
                    </div>
                  </div>

                  {state.pinnedQueue.length > 0 ? (
                    <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                      {state.pinnedQueue.map((qMsg, idx) => (
                        <div
                          key={qMsg.id}
                          className="flex items-start justify-between gap-2 p-2 rounded-md bg-[#0C0F14] border border-white/[0.06]"
                        >
                          <button
                            type="button"
                            onClick={() => handleTogglePin(qMsg)}
                            className="min-w-0 flex-1 text-left space-y-0.5 hover:opacity-85"
                          >
                            <div className="text-[11px] font-semibold flex items-center gap-1.5">
                              <span className="font-mono text-slate-500">#{idx + 1}</span>
                              <span style={{ color: qMsg.authorColor }}>{qMsg.author}</span>
                            </div>
                            <p className="text-xs text-slate-300 line-clamp-1">{qMsg.text}</p>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveFromQueue(qMsg.id)}
                            title="Sıradan çıkar"
                            className="p-1 text-slate-500 hover:text-red-400 shrink-0"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[11px] text-slate-500 leading-relaxed">
                      Sohbet satırlarındaki Sıra butonuyla soruları biriktirip buradan sırayla ekrana alabilirsin.
                    </p>
                  )}
                </div>
              </div>
            )}

            {overlayConfigTab === 'feed' && (
              <div className="space-y-3.5">
                <div className="space-y-2">
                  {renderOverlayLinkRow(
                    'Birleşik Sohbet (/chat-overlay)',
                    '/chat-overlay',
                    chatOverlayUrl,
                    'feed'
                  )}
                  {renderOverlayLinkRow(
                    'Sadece Kick Sohbeti (/chat-overlay/kick)',
                    '/chat-overlay/kick',
                    chatKickOverlayUrl,
                    'feed-kick',
                    'text-[#53FC18]'
                  )}
                  {renderOverlayLinkRow(
                    'Sadece YouTube Sohbeti (/chat-overlay/youtube)',
                    '/chat-overlay/youtube',
                    chatYtOverlayUrl,
                    'feed-yt',
                    'text-red-400'
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <label className="space-y-1">
                    <span className="block text-slate-400">Görünüm</span>
                    <select
                      value={state.chatOverlaySettings.theme}
                      onChange={(e) =>
                        handleUpdateChatOverlaySettings({
                          theme: e.target.value as ChatOverlayTheme,
                        })
                      }
                      className="w-full px-2.5 py-2 rounded-lg bg-[#141922] border border-white/10 text-slate-200 focus:outline-none"
                    >
                      <option value="transparent-shadow">Tam Şeffaf Gölge</option>
                      <option value="dark-glass">Koyu Yarı Saydam</option>
                      <option value="kick-emerald">Kick Çerçeveli</option>
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="block text-slate-400">Hizalama</span>
                    <select
                      value={state.chatOverlaySettings.align}
                      onChange={(e) =>
                        handleUpdateChatOverlaySettings({
                          align: e.target.value as ChatOverlayAlign,
                        })
                      }
                      className="w-full px-2.5 py-2 rounded-lg bg-[#141922] border border-white/10 text-slate-200 focus:outline-none"
                    >
                      <option value="left">Sola Yaslı</option>
                      <option value="right">Sağa Yaslı</option>
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="block text-slate-400">Yazı Boyutu</span>
                    <select
                      value={state.chatOverlaySettings.fontSize}
                      onChange={(e) =>
                        handleUpdateChatOverlaySettings({
                          fontSize: e.target.value as OverlayFontSize,
                        })
                      }
                      className="w-full px-2.5 py-2 rounded-lg bg-[#141922] border border-white/10 text-slate-200 focus:outline-none"
                    >
                      <option value="xs">Çok Küçük (Kompakt)</option>
                      <option value="sm">Küçük</option>
                      <option value="md">Orta</option>
                      <option value="lg">Büyük</option>
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="block text-slate-400">Satır Sayısı</span>
                    <select
                      value={state.chatOverlaySettings.maxMessages}
                      onChange={(e) =>
                        handleUpdateChatOverlaySettings({
                          maxMessages: Number(e.target.value),
                        })
                      }
                      className="w-full px-2.5 py-2 rounded-lg bg-[#141922] border border-white/10 text-slate-200 focus:outline-none"
                    >
                      <option value={10}>Son 10 mesaj</option>
                      <option value={15}>Son 15 mesaj</option>
                      <option value={20}>Son 20 mesaj</option>
                      <option value={30}>Son 30 mesaj</option>
                      <option value={40}>Son 40 mesaj</option>
                      <option value={50}>Son 50 mesaj</option>
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="block text-slate-400">Giriş Animasyonu</span>
                    <select
                      value={state.chatOverlaySettings.animation}
                      onChange={(e) =>
                        handleUpdateChatOverlaySettings({
                          animation: e.target.value as ChatOverlayAnimation,
                        })
                      }
                      className="w-full px-2.5 py-2 rounded-lg bg-[#141922] border border-white/10 text-slate-200 focus:outline-none"
                    >
                      <option value="slide-up">Alttan Kayma</option>
                      <option value="slide-side">Yandan Giriş</option>
                      <option value="fade">Yumuşak Geçiş</option>
                      <option value="none">Animasyonsuz</option>
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="block text-slate-400">Yazı Tipi</span>
                    <select
                      value={state.chatOverlaySettings.fontFamily}
                      onChange={(e) =>
                        handleUpdateChatOverlaySettings({
                          fontFamily: e.target.value as OverlayFontFamily,
                        })
                      }
                      className="w-full px-2.5 py-2 rounded-lg bg-[#141922] border border-white/10 text-slate-200 focus:outline-none"
                    >
                      <option value="plus-jakarta">Plus Jakarta</option>
                      <option value="inter">Inter</option>
                      <option value="jetbrains-mono">JetBrains Mono</option>
                      <option value="system">Sistem</option>
                    </select>
                  </label>

                  <label className="space-y-1 col-span-2">
                    <span className="block text-slate-400">Mesaj Ömrü</span>
                    <select
                      value={state.chatOverlaySettings.hideAfterSeconds}
                      onChange={(e) =>
                        handleUpdateChatOverlaySettings({
                          hideAfterSeconds: Number(e.target.value),
                        })
                      }
                      className="w-full px-2.5 py-2 rounded-lg bg-[#141922] border border-white/10 text-slate-200 focus:outline-none"
                    >
                      <option value={0}>Kalıcı (yeni geldikçe kayar)</option>
                      <option value={15}>15 saniye sonra gizle</option>
                      <option value={30}>30 saniye sonra gizle</option>
                      <option value={60}>60 saniye sonra gizle</option>
                    </select>
                  </label>
                </div>

                <label className="block space-y-1.5 text-xs">
                  <div className="flex items-center justify-between text-slate-400">
                    <span>Kutu Maks. Genişlik</span>
                    <span className="font-mono tabular-nums text-slate-200">
                      {state.chatOverlaySettings.maxWidth}px
                    </span>
                  </div>
                  <input
                    type="range"
                    min={280}
                    max={720}
                    step={10}
                    value={state.chatOverlaySettings.maxWidth}
                    onChange={(e) =>
                      handleUpdateChatOverlaySettings({ maxWidth: Number(e.target.value) })
                    }
                    className="w-full accent-[#53FC18] cursor-pointer"
                  />
                </label>

                <label className="block space-y-1.5 text-xs">
                  <div className="flex items-center justify-between text-slate-400">
                    <span>Kutu Arka Plan Opaklığı</span>
                    <span className="font-mono tabular-nums text-slate-200">
                      %{state.chatOverlaySettings.bgOpacity}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={2}
                    value={state.chatOverlaySettings.bgOpacity}
                    onChange={(e) =>
                      handleUpdateChatOverlaySettings({ bgOpacity: Number(e.target.value) })
                    }
                    className="w-full accent-[#53FC18] cursor-pointer"
                  />
                </label>

                {renderAccentPicker(state.chatOverlaySettings.accentColor, (accentColor) =>
                  handleUpdateChatOverlaySettings({ accentColor })
                )}

                <div className="flex items-center gap-4 text-xs text-slate-300">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={state.chatOverlaySettings.showPlatform}
                      onChange={(e) =>
                        handleUpdateChatOverlaySettings({ showPlatform: e.target.checked })
                      }
                      className="accent-[#53FC18]"
                    />
                    Platform etiketi
                  </label>

                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={state.chatOverlaySettings.showBadges}
                      onChange={(e) =>
                        handleUpdateChatOverlaySettings({ showBadges: e.target.checked })
                      }
                      className="accent-[#53FC18]"
                    />
                    Rozetler
                  </label>
                </div>
              </div>
            )}

            {overlayConfigTab === 'stats' && (
              <div className="space-y-3.5">
                <div className="space-y-2">
                  {renderOverlayLinkRow(
                    'Birleşik İstatistik (/stats-overlay)',
                    '/stats-overlay',
                    statsOverlayUrl,
                    'stats'
                  )}
                  {renderOverlayLinkRow(
                    'Sadece Kick İzleyici (/stats-overlay/kick)',
                    '/stats-overlay/kick',
                    statsKickOverlayUrl,
                    'stats-kick',
                    'text-[#53FC18]'
                  )}
                  {renderOverlayLinkRow(
                    'YouTube İzleyici & Beğeni (/stats-overlay/youtube)',
                    '/stats-overlay/youtube',
                    statsYtOverlayUrl,
                    'stats-yt',
                    'text-red-400'
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <label className="space-y-1">
                    <span className="block text-slate-400">Konum</span>
                    <select
                      value={state.statsOverlaySettings.position}
                      onChange={(e) =>
                        handleUpdateStatsOverlaySettings({
                          position: e.target.value as StatsOverlayPosition,
                        })
                      }
                      className="w-full px-2.5 py-2 rounded-lg bg-[#141922] border border-white/10 text-slate-200 focus:outline-none"
                    >
                      <option value="top-right">Sağ Üst</option>
                      <option value="top-left">Sol Üst</option>
                      <option value="bottom-right">Sağ Alt</option>
                      <option value="bottom-left">Sol Alt</option>
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="block text-slate-400">Görünüm</span>
                    <select
                      value={state.statsOverlaySettings.theme}
                      onChange={(e) =>
                        handleUpdateStatsOverlaySettings({
                          theme: e.target.value as StatsOverlayTheme,
                        })
                      }
                      className="w-full px-2.5 py-2 rounded-lg bg-[#141922] border border-white/10 text-slate-200 focus:outline-none"
                    >
                      <option value="studio-dark">Stüdyo Koyu</option>
                      <option value="kick-emerald">Kick Yeşili</option>
                      <option value="transparent-shadow">Tam Şeffaf Gölge</option>
                    </select>
                  </label>

                  <label className="space-y-1 col-span-2">
                    <span className="block text-slate-400">Yazı Tipi</span>
                    <select
                      value={state.statsOverlaySettings.fontFamily}
                      onChange={(e) =>
                        handleUpdateStatsOverlaySettings({
                          fontFamily: e.target.value as OverlayFontFamily,
                        })
                      }
                      className="w-full px-2.5 py-2 rounded-lg bg-[#141922] border border-white/10 text-slate-200 focus:outline-none"
                    >
                      <option value="plus-jakarta">Plus Jakarta</option>
                      <option value="inter">Inter</option>
                      <option value="jetbrains-mono">JetBrains Mono</option>
                      <option value="system">Sistem</option>
                    </select>
                  </label>
                </div>

                <label className="block space-y-1.5 text-xs">
                  <div className="flex items-center justify-between text-slate-400">
                    <span>Arka Plan Opaklığı</span>
                    <span className="font-mono tabular-nums text-slate-200">
                      %{state.statsOverlaySettings.bgOpacity}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={2}
                    value={state.statsOverlaySettings.bgOpacity}
                    onChange={(e) =>
                      handleUpdateStatsOverlaySettings({ bgOpacity: Number(e.target.value) })
                    }
                    className="w-full accent-[#53FC18] cursor-pointer"
                  />
                </label>

                {renderAccentPicker(state.statsOverlaySettings.accentColor, (accentColor) =>
                  handleUpdateStatsOverlaySettings({ accentColor })
                )}

                <div className="flex flex-col gap-2 text-xs text-slate-300">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={state.statsOverlaySettings.showViewers}
                      onChange={(e) =>
                        handleUpdateStatsOverlaySettings({ showViewers: e.target.checked })
                      }
                      className="accent-[#53FC18]"
                    />
                    İzleyici sayısını göster
                  </label>

                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={state.statsOverlaySettings.showLikes}
                      onChange={(e) =>
                        handleUpdateStatsOverlaySettings({ showLikes: e.target.checked })
                      }
                      className="accent-[#53FC18]"
                    />
                    Beğeni sayısını göster (YouTube)
                  </label>

                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={state.statsOverlaySettings.showPlatformBreakdown}
                      onChange={(e) =>
                        handleUpdateStatsOverlaySettings({
                          showPlatformBreakdown: e.target.checked,
                        })
                      }
                      className="accent-[#53FC18]"
                    />
                    Kick ve YouTube izleyicilerini ayrı göster
                  </label>
                </div>
              </div>
            )}

            {/* Offline OBS Verification Action */}
            <form onSubmit={handleSendTestMessage} className="pt-2 border-t border-white/[0.06] space-y-2">
              <span className="block text-xs text-slate-400">
                Yayın dışıyken OBS test mesajı gönder
              </span>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={testText}
                  onChange={(e) => setTestText(e.target.value)}
                  placeholder="Özel test mesajı (isteğe bağlı)"
                  className="flex-1 min-w-0 px-3 py-2 text-xs rounded-lg bg-[#141922] border border-white/10 text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-white/25"
                />
                <button
                  type="submit"
                  disabled={testBusy}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-white/10 text-white hover:bg-white/15 transition-colors whitespace-nowrap shrink-0"
                >
                  <Send className="w-3.5 h-3.5" />
                  Test Et
                </button>
              </div>
            </form>
          </section>

          <hr className="border-white/[0.06]" />

          {/* Stream Flow & Noise Control */}
          <section className="space-y-3">
            <h2 className="text-sm font-semibold text-white">Akış ve Gürültü Kontrolü</h2>
            <div className="flex flex-col gap-2 text-xs text-slate-300">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={state.chatFilterSettings.hideCommands}
                  onChange={(e) =>
                    handleUpdateChatFilterSettings({ hideCommands: e.target.checked })
                  }
                  className="accent-[#53FC18]"
                />
                Komutları OBS sohbetinden gizle (!...)
              </label>

              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={state.chatFilterSettings.hideBots}
                  onChange={(e) =>
                    handleUpdateChatFilterSettings({ hideBots: e.target.checked })
                  }
                  className="accent-[#53FC18]"
                />
                Bot mesajlarını gizle (Nightbot, BotRix vb.)
              </label>

              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={state.chatFilterSettings.applyFilterToDashboard}
                  onChange={(e) =>
                    handleUpdateChatFilterSettings({
                      applyFilterToDashboard: e.target.checked,
                    })
                  }
                  className="accent-[#53FC18]"
                />
                Gizlenenleri bu panelden de kaldır
              </label>

              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={state.chatFilterSettings.highlightQuestions}
                  onChange={(e) =>
                    handleUpdateChatFilterSettings({
                      highlightQuestions: e.target.checked,
                    })
                  }
                  className="accent-[#53FC18]"
                />
                Soruları panelde vurgula (?, @kanal)
              </label>
            </div>
          </section>

          <hr className="border-white/[0.06]" />

          {/* Subtle Dashboard-only Support Sound Alert */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-white inline-flex items-center gap-1.5">
                {state.soundSettings.enabled ? (
                  <Volume2 className="w-4 h-4 text-[#53FC18]" />
                ) : (
                  <VolumeX className="w-4 h-4 text-slate-500" />
                )}
                Ses Bildirimleri
              </h2>
              <button
                type="button"
                onClick={() => {
                  unlockNotificationAudio();
                  playSupportChime(state.soundSettings.volume);
                }}
                className="px-2.5 py-1 rounded-md text-[11px] font-medium bg-white/10 text-slate-200 hover:bg-white/15 transition-colors"
              >
                Sesi Dene
              </button>
            </div>

            <label className="inline-flex items-center gap-2 cursor-pointer text-xs text-slate-300">
              <input
                type="checkbox"
                checked={state.soundSettings.enabled}
                onChange={(e) => {
                  unlockNotificationAudio();
                  handleUpdateSoundSettings({ enabled: e.target.checked });
                }}
                className="accent-[#53FC18]"
              />
              Abonelik / destek gelince hafif ses çal
            </label>

            <label className="block space-y-1.5 text-xs">
              <div className="flex items-center justify-between text-slate-400">
                <span>Bildirim Sesi</span>
                <span className="font-mono tabular-nums text-slate-200">
                  %{state.soundSettings.volume}
                </span>
              </div>
              <input
                type="range"
                min={5}
                max={100}
                step={5}
                disabled={!state.soundSettings.enabled}
                value={state.soundSettings.volume}
                onChange={(e) =>
                  handleUpdateSoundSettings({ volume: Number(e.target.value) })
                }
                className="w-full accent-[#53FC18] cursor-pointer disabled:opacity-40"
              />
            </label>

            <p className="text-[11px] text-slate-500 leading-relaxed">
              Yalnızca bu panel sekmesinde hafif bildirim sesi çalar; yayın ekranına isim veya uyarı yansıtılmaz.
            </p>
          </section>
        </aside>
        )}

        {/* Right Main Viewport: Genel Split, Chat Feed, Events, or Full OBS Stage Preview */}
        <main className="flex flex-col min-h-0 bg-[#090B0E] relative">
          {/* Mobile Tab Switcher */}
          <div className="flex md:hidden items-center gap-2 px-4 py-2.5 border-b border-white/[0.08] overflow-x-auto shrink-0">
            <button
              type="button"
              onClick={() => setSidebarCollapsed((v) => !v)}
              title={sidebarCollapsed ? 'Sol paneli aç' : 'Sol paneli gizle'}
              aria-label={sidebarCollapsed ? 'Sol paneli aç' : 'Sol paneli gizle'}
              className={`p-1.5 rounded-md border shrink-0 transition-colors ${
                sidebarCollapsed
                  ? 'border-[#53FC18]/40 bg-[#53FC18]/10 text-[#53FC18]'
                  : 'border-white/10 text-slate-300'
              }`}
            >
              <MoreVertical className="w-4 h-4" />
            </button>
            {(
              [
                { id: 'overview', label: 'Genel' },
                { id: 'all', label: 'Tümü' },
                { id: 'kick', label: 'Kick' },
                { id: 'youtube', label: 'YouTube' },
                {
                  id: 'events',
                  label:
                    supportEventsCount > 0
                      ? `Etkinlikler (${supportEventsCount})`
                      : 'Etkinlikler',
                },
                { id: 'preview', label: 'OBS Önizleme' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                  activeTab === tab.id
                    ? 'bg-white/15 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {activeTab === 'preview' ? (
            <div className="flex-1 p-6 flex flex-col gap-6 overflow-y-auto min-h-0">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <button
                    type="button"
                    onClick={() => setSidebarCollapsed((v) => !v)}
                    title={sidebarCollapsed ? 'Sol paneli aç' : 'Sol paneli gizle'}
                    aria-label={sidebarCollapsed ? 'Sol paneli aç' : 'Sol paneli gizle'}
                    className={`hidden md:inline-flex p-1.5 mt-0.5 rounded-lg border transition-colors shrink-0 ${
                      sidebarCollapsed
                        ? 'border-[#53FC18]/40 bg-[#53FC18]/10 text-[#53FC18] hover:bg-[#53FC18]/20'
                        : 'border-white/10 text-slate-400 hover:text-white hover:bg-white/10'
                    }`}
                  >
                    <MoreVertical className="w-4 h-4" />
                  </button>
                  <div>
                    <h1 className="text-base font-semibold text-white">OBS Browser Source Önizlemesi</h1>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Soru Kartı (<span className="font-mono text-slate-200">/overlay</span>), Kayan
                      Şeffaf Sohbet (<span className="font-mono text-slate-200">/chat-overlay</span>)
                      ve İstatistik (<span className="font-mono text-slate-200">/stats-overlay</span>)
                      kaynaklarını OBS’e ayrı ayrı ekleyebilirsin.
                    </p>
                  </div>
                </div>
                {state.pinnedMessage && (
                  <button
                    type="button"
                    onClick={handleClearOverlay}
                    className="px-3.5 py-2 rounded-lg text-xs font-medium bg-white/10 text-slate-200 hover:bg-white/15 transition-colors whitespace-nowrap"
                  >
                    Seçili Mesajı Kaldır
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                {/* Preview 1: Pinned Q&A Message */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-200">
                      1. Seçili Soru / Mesaj Kartı (/overlay)
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopyUrl('pinned')}
                      className="text-slate-400 hover:text-white underline underline-offset-2"
                    >
                      {copiedKey === 'pinned' ? 'Kopyalandı' : 'Linki Kopyala'}
                    </button>
                  </div>
                  <div
                    className={`relative w-full aspect-video rounded-xl border border-white/10 bg-[#050608] overflow-hidden flex ${
                      state.overlaySettings.position === 'bottom-center'
                        ? 'items-end justify-center pb-6 px-6'
                        : state.overlaySettings.position === 'top-left'
                          ? 'items-start justify-start pt-6 pl-6 pr-6'
                          : 'items-end justify-start pb-6 pl-6 pr-6'
                    }`}
                    style={{
                      backgroundImage:
                        'radial-gradient(rgba(255,255,255,0.06) 1px, transparent 1px)',
                      backgroundSize: '20px 20px',
                    }}
                  >
                    <OverlayCard
                      message={state.pinnedMessage}
                      settings={state.overlaySettings}
                      compact
                    />
                    {!state.pinnedMessage && (
                      <div className="m-auto text-center space-y-1.5 max-w-xs">
                        <p className="text-xs font-medium text-slate-300">
                          Seçili soru mesajı yok
                        </p>
                        <p className="text-xs text-slate-500">
                          Sohbetten bir mesaja tıkladığında burada görünür.
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                {/* Preview 2: Transparent Scrolling Chat */}
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-slate-200">
                        2. Kayan Şeffaf Sohbet
                      </span>
                      <div className="inline-flex rounded-md bg-[#141922] border border-white/10 p-0.5">
                        {(
                          [
                            { id: 'all', label: 'Tümü' },
                            { id: 'kick', label: 'Kick' },
                            { id: 'youtube', label: 'YouTube' },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setPreviewChatFilter(opt.id)}
                            className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors ${
                              previewChatFilter === opt.id
                                ? 'bg-white/15 text-white'
                                : 'text-slate-400 hover:text-slate-200'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopyUrl(
                          previewChatFilter === 'kick'
                            ? 'feed-kick'
                            : previewChatFilter === 'youtube'
                              ? 'feed-yt'
                              : 'feed'
                        )
                      }
                      className="text-slate-400 hover:text-white underline underline-offset-2"
                    >
                      {copiedKey ===
                      (previewChatFilter === 'kick'
                        ? 'feed-kick'
                        : previewChatFilter === 'youtube'
                          ? 'feed-yt'
                          : 'feed')
                        ? 'Kopyalandı'
                        : 'Linki Kopyala'}
                    </button>
                  </div>
                  <div
                    className={`relative w-full aspect-video rounded-xl border border-white/10 bg-[#050608] overflow-hidden flex items-end p-5 ${
                      state.chatOverlaySettings.align === 'right' ? 'justify-end' : 'justify-start'
                    }`}
                    style={{
                      backgroundImage:
                        'radial-gradient(rgba(255,255,255,0.06) 1px, transparent 1px)',
                      backgroundSize: '20px 20px',
                    }}
                  >
                    {state.messages.some(
                      (m) =>
                        (previewChatFilter === 'all' || m.platform === previewChatFilter) &&
                        !shouldFilterChatMessage(m, state.chatFilterSettings)
                    ) ? (
                      <ChatFeedOverlay
                        messages={state.messages}
                        settings={state.chatOverlaySettings}
                        filterSettings={state.chatFilterSettings}
                        platformFilter={previewChatFilter}
                        compactPreview
                      />
                    ) : (
                      <div className="m-auto text-center space-y-1.5 max-w-xs">
                        <p className="text-xs font-medium text-slate-300">Sohbet akışı boş</p>
                        <p className="text-xs text-slate-500">
                          Seçili platformdan gelen mesajlar burada şeffaf şekilde yukarı doğru akar.
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                {/* Preview 3: Optional Live Viewer & Like Stats */}
                <div className="space-y-2.5 xl:col-span-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-slate-200">
                        3. İsteğe Bağlı İzleyici & Beğeni Sayacı
                      </span>
                      <div className="inline-flex rounded-md bg-[#141922] border border-white/10 p-0.5">
                        {(
                          [
                            { id: 'all', label: 'Birleşik' },
                            { id: 'kick', label: 'Kick' },
                            { id: 'youtube', label: 'YouTube' },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setPreviewStatsFilter(opt.id)}
                            className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors ${
                              previewStatsFilter === opt.id
                                ? 'bg-white/15 text-white'
                                : 'text-slate-400 hover:text-slate-200'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopyUrl(
                          previewStatsFilter === 'kick'
                            ? 'stats-kick'
                            : previewStatsFilter === 'youtube'
                              ? 'stats-yt'
                              : 'stats'
                        )
                      }
                      className="text-slate-400 hover:text-white underline underline-offset-2"
                    >
                      {copiedKey ===
                      (previewStatsFilter === 'kick'
                        ? 'stats-kick'
                        : previewStatsFilter === 'youtube'
                          ? 'stats-yt'
                          : 'stats')
                        ? 'Kopyalandı'
                        : 'Linki Kopyala'}
                    </button>
                  </div>
                  <div
                    className={`relative w-full h-40 rounded-xl border border-white/10 bg-[#050608] overflow-hidden flex p-6 ${
                      state.statsOverlaySettings.position === 'top-left'
                        ? 'items-start justify-start'
                        : state.statsOverlaySettings.position === 'bottom-left'
                          ? 'items-end justify-start'
                          : state.statsOverlaySettings.position === 'bottom-right'
                            ? 'items-end justify-end'
                            : 'items-start justify-end'
                    }`}
                    style={{
                      backgroundImage:
                        'radial-gradient(rgba(255,255,255,0.06) 1px, transparent 1px)',
                      backgroundSize: '20px 20px',
                    }}
                  >
                    <StatsOverlayWidget
                      connections={state.connections}
                      settings={state.statsOverlaySettings}
                      platformFilter={previewStatsFilter}
                    />
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <>
              {/* Feed Toolbar + Live Viewer/Like Readout on the Right */}
              <div className="px-5 py-3.5 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-3 text-xs text-slate-400">
                  <button
                    type="button"
                    onClick={() => setSidebarCollapsed((v) => !v)}
                    title={sidebarCollapsed ? 'Sol paneli aç' : 'Sol paneli gizle'}
                    aria-label={sidebarCollapsed ? 'Sol paneli aç' : 'Sol paneli gizle'}
                    className={`hidden md:inline-flex p-1.5 rounded-lg border transition-colors shrink-0 ${
                      sidebarCollapsed
                        ? 'border-[#53FC18]/40 bg-[#53FC18]/10 text-[#53FC18] hover:bg-[#53FC18]/20'
                        : 'border-white/10 text-slate-400 hover:text-white hover:bg-white/10'
                    }`}
                  >
                    <MoreVertical className="w-4 h-4" />
                  </button>
                  <span className="font-medium text-slate-200">
                    {activeTab === 'overview'
                      ? 'Genel Yayın Görünümü'
                      : activeTab === 'events'
                        ? 'Abonelik ve Destek Etkinlikleri'
                        : 'Canlı Sohbet Akışı'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    {activeTab === 'overview'
                      ? `${overviewChatMessages.length} sohbet · ${supportEventsCount} destek`
                      : `${filteredMessages.length} kayıt`}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className={socketConnected ? 'text-emerald-400' : 'text-amber-400'}>
                    {socketConnected ? 'Gerçek zamanlı bağlı' : 'Yeniden bağlanıyor...'}
                  </span>
                </div>

                {/* Right side: Live Viewers, Likes, Search & Controls */}
                <div className="flex items-center gap-3 flex-wrap">
                  <div
                    className="flex items-center gap-3 pr-3 border-r border-white/10 text-xs font-mono tabular-nums text-slate-300"
                    title={`Kick: ${formatMetric(kickConn.viewerCount)} · YouTube: ${formatMetric(ytConn.viewerCount)}`}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Eye className="w-3.5 h-3.5 text-[#53FC18]" />
                      <span>{formatMetric(totalViewers)}</span>
                      <span className="font-sans text-slate-400">izleyici</span>
                    </span>
                    {isYouTubeActive && (
                      <>
                        <span className="text-slate-600" aria-hidden="true">
                          ·
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <ThumbsUp className="w-3.5 h-3.5 text-red-400" />
                          <span>{formatMetric(ytLikes)}</span>
                          <span className="font-sans text-slate-400">beğeni</span>
                        </span>
                      </>
                    )}
                  </div>

                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Mesaj veya kullanıcı ara..."
                      className="pl-8 pr-3 py-1.5 w-44 text-xs rounded-lg bg-[#141922] border border-white/10 text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-white/25"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => setQuestionsOnly((v) => !v)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                      questionsOnly
                        ? 'border-[#53FC18]/60 bg-[#53FC18]/15 text-[#53FC18]'
                        : 'border-white/10 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    Sorular (?)
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setSortOrder((prev) =>
                        prev === 'newest-first' ? 'newest-last' : 'newest-first'
                      );
                      setUserScrolledAway(false);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-white/10 text-slate-200 hover:bg-white/10 transition-colors whitespace-nowrap"
                  >
                    {sortOrder === 'newest-first' ? (
                      <>
                        <ArrowUp className="w-3.5 h-3.5 text-[#53FC18]" />
                        En Yeni Üstte
                      </>
                    ) : (
                      <>
                        <ArrowDown className="w-3.5 h-3.5 text-[#53FC18]" />
                        En Yeni Altta
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleClearMessages}
                    disabled={state.messages.length === 0}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-white/10 text-slate-300 hover:bg-white/10 disabled:opacity-40 transition-colors whitespace-nowrap"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Temizle
                  </button>
                </div>
              </div>

              {activeTab === 'overview' ? (
                <>
                  {/* Active On-Air Pinned Strip */}
                  {state.pinnedMessage && (
                    <div className="px-5 py-2.5 border-b border-white/[0.08] bg-[#0D1118] flex items-center justify-between gap-4 shrink-0">
                      <div className="min-w-0 flex items-center gap-3 text-xs">
                        <span
                          className={`font-mono font-semibold shrink-0 ${
                            state.pinnedMessage.platform === 'youtube'
                              ? 'text-red-400'
                              : 'text-[#53FC18]'
                          }`}
                        >
                          YAYINDA
                        </span>
                        <span
                          className="font-semibold shrink-0"
                          style={{ color: state.pinnedMessage.authorColor }}
                        >
                          {state.pinnedMessage.author}
                        </span>
                        {state.pinnedMessage.highlightLabel && (
                          <span className="font-mono text-amber-300 shrink-0">
                            {state.pinnedMessage.highlightLabel}
                          </span>
                        )}
                        <span className="text-slate-300 truncate">{state.pinnedMessage.text}</span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {state.pinnedQueue.length > 0 && (
                          <button
                            type="button"
                            onClick={handleNextQueued}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium bg-[#53FC18]/15 text-[#53FC18] hover:bg-[#53FC18]/25 transition-colors whitespace-nowrap"
                          >
                            <SkipForward className="w-3.5 h-3.5" />
                            Sonraki ({state.pinnedQueue.length})
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={handleClearOverlay}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium border border-white/10 text-slate-300 hover:bg-white/10 transition-colors whitespace-nowrap"
                        >
                          <X className="w-3.5 h-3.5" />
                          Kaldır
                        </button>
                      </div>
                    </div>
                  )}

                  {/* 2-Column Split: Left Chat Stream + Right Super Chat & Memberships */}
                  <div className="flex-1 min-h-0 grid grid-cols-1 xl:grid-cols-[1fr_370px] divide-y xl:divide-y-0 xl:divide-x divide-white/[0.08]">
                    {/* Left Column: Main Chat */}
                    <section className="flex flex-col min-h-0 relative">
                      <div className="px-4 py-2.5 border-b border-white/[0.06] bg-[#0B0E13] flex items-center justify-between text-xs shrink-0">
                        <span className="inline-flex items-center gap-2 font-semibold text-slate-200 tracking-wide">
                          <MessageSquare className="w-3.5 h-3.5 text-[#53FC18]" />
                          Sohbet
                        </span>
                        <span className="font-mono tabular-nums text-slate-400">
                          {overviewChatMessages.length} mesaj
                        </span>
                      </div>

                      <div
                        ref={feedScrollRef}
                        onScroll={handleFeedScroll}
                        className="flex-1 min-h-0 overflow-y-auto divide-y divide-white/[0.05]"
                      >
                        {loading ? (
                          <div className="p-5 space-y-3">
                            <div className="h-10 rounded-lg bg-white/[0.04] animate-pulse" />
                            <div className="h-10 rounded-lg bg-white/[0.04] animate-pulse" />
                            <div className="h-10 rounded-lg bg-white/[0.04] animate-pulse" />
                          </div>
                        ) : overviewChatMessages.length === 0 ? (
                          <div className="h-full min-h-[280px] flex items-center justify-center p-8">
                            <div className="max-w-sm text-center space-y-2">
                              <h3 className="text-sm font-semibold text-white">
                                {questionsOnly
                                  ? 'Eşleşen soru mesajı bulunamadı'
                                  : 'Henüz sohbet mesajı yok'}
                              </h3>
                              <p className="text-xs text-slate-400 leading-relaxed">
                                {questionsOnly
                                  ? 'İçinde soru işareti veya kanal etiketi geçen mesajlar burada listelenir.'
                                  : 'Sol panelden bir Kick kanalı veya YouTube canlı yayını bağlayın.'}
                              </p>
                            </div>
                          </div>
                        ) : (
                          overviewChatMessages.map((msg) => {
                            const isPinned = state.pinnedMessage?.id === msg.id;
                            const isQueued = queuedIdSet.has(msg.id);
                            const isQuestion =
                              state.chatFilterSettings.highlightQuestions &&
                              isQuestionMessage(msg, channelHints);
                            const initialChar = (msg.author.trim()[0] || '?').toUpperCase();
                            return (
                              <div
                                key={msg.id}
                                className={`group w-full px-4 py-2.5 flex items-start gap-3 transition-colors hover:bg-white/[0.03] ${
                                  isPinned
                                    ? 'bg-[#53FC18]/[0.08]'
                                    : isQuestion
                                      ? 'bg-sky-500/[0.05]'
                                      : ''
                                }`}
                              >
                                <span
                                  aria-hidden="true"
                                  className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 mt-0.5"
                                  style={{
                                    backgroundColor: hexToRgba(msg.authorColor, 18, '83, 252, 24'),
                                    color: msg.authorColor,
                                  }}
                                >
                                  {initialChar}
                                </span>

                                <button
                                  type="button"
                                  onClick={() => handleTogglePin(msg)}
                                  className="min-w-0 flex-1 text-left space-y-0.5 focus-visible:outline-none"
                                >
                                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                                    <span
                                      className="font-semibold"
                                      style={{ color: msg.authorColor }}
                                    >
                                      {msg.author}
                                    </span>
                                    {msg.badges.length > 0 && (
                                      <ChatBadges
                                        badges={msg.badges}
                                        iconSizeClass="w-3.5 h-3.5"
                                        textClass="font-mono text-slate-400"
                                      />
                                    )}
                                    <span
                                      className={`font-mono text-[11px] ${
                                        msg.platform === 'kick' ? 'text-[#53FC18]' : 'text-red-400'
                                      }`}
                                    >
                                      {msg.platform === 'kick' ? 'Kick' : 'YT'}
                                    </span>
                                    {isQuestion && (
                                      <span className="font-mono text-[11px] text-sky-300">
                                        · Soru
                                      </span>
                                    )}
                                  </div>

                                  <div className="text-sm text-slate-200 leading-snug">
                                    <MessageContent segments={msg.segments} />
                                  </div>
                                </button>

                                <div className="flex items-center gap-1.5 shrink-0 self-start pt-0.5">
                                  <span className="font-mono tabular-nums text-[11px] text-slate-500 mr-1">
                                    {formatTime(msg.timestamp)}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      isQueued
                                        ? handleRemoveFromQueue(msg.id)
                                        : handleAddToQueue(msg)
                                    }
                                    title={isQueued ? 'Sıradan çıkar' : 'Soru kuyruğuna ekle'}
                                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] font-medium transition-colors whitespace-nowrap ${
                                      isQueued
                                        ? 'bg-sky-500/15 text-sky-300'
                                        : 'opacity-0 group-hover:opacity-100 focus-visible:opacity-100 text-slate-400 hover:text-white hover:bg-white/10'
                                    }`}
                                  >
                                    <ListPlus className="w-3 h-3" />
                                    {isQueued ? 'Sırada' : 'Sıra'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleTogglePin(msg)}
                                    className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors whitespace-nowrap ${
                                      isPinned
                                        ? 'text-[#53FC18] bg-[#53FC18]/15'
                                        : 'opacity-0 group-hover:opacity-100 focus-visible:opacity-100 text-slate-400 hover:text-white hover:bg-white/10'
                                    }`}
                                  >
                                    {isPinned ? 'Yayında' : 'Soru Yansıt'}
                                  </button>
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>

                      {userScrolledAway && overviewChatMessages.length > 0 && (
                        <div className="absolute bottom-4 right-4 z-10">
                          <button
                            type="button"
                            onClick={jumpToNewest}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#181D27] border border-white/15 text-white shadow-lg hover:bg-[#222938] transition-colors"
                          >
                            {sortOrder === 'newest-first' ? (
                              <ArrowUp className="w-3.5 h-3.5 text-[#53FC18]" />
                            ) : (
                              <ArrowDown className="w-3.5 h-3.5 text-[#53FC18]" />
                            )}
                            En Yeniye Dön
                          </button>
                        </div>
                      )}
                    </section>

                    {/* Right Column: Split Super Chats/Gifts & Subscriptions/Memberships */}
                    <div className="flex flex-col min-h-0 divide-y divide-white/[0.08] bg-[#0B0D12]">
                      {/* Top Right: Super Chats & Gifted Subs */}
                      <section className="flex-1 min-h-0 flex flex-col">
                        <div className="px-4 py-2.5 border-b border-white/[0.06] bg-[#0C0F14] flex items-center justify-between text-xs shrink-0">
                          <span className="inline-flex items-center gap-2 font-semibold text-slate-200 tracking-wide">
                            <Gift className="w-3.5 h-3.5 text-amber-400" />
                            Super Chat & Hediyeler
                          </span>
                          <span className="font-mono tabular-nums text-slate-400">
                            {paidAndGiftMessages.length}
                          </span>
                        </div>
                        <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-white/[0.05]">
                          {paidAndGiftMessages.length === 0 ? (
                            <div className="h-full min-h-[140px] flex items-center justify-center p-6 text-center text-xs text-slate-500">
                              Henüz Super Chat veya hediye abonelik yok.
                            </div>
                          ) : (
                            paidAndGiftMessages.map((msg) => {
                              const isPinned = state.pinnedMessage?.id === msg.id;
                              const initialChar = (msg.author.trim()[0] || '?').toUpperCase();
                              return (
                                <button
                                  key={msg.id}
                                  type="button"
                                  onClick={() => handleTogglePin(msg)}
                                  className={`w-full text-left px-4 py-2.5 flex items-start gap-2.5 transition-colors hover:bg-white/[0.04] ${
                                    isPinned ? 'bg-[#53FC18]/[0.08]' : 'bg-amber-500/[0.03]'
                                  }`}
                                >
                                  <span
                                    aria-hidden="true"
                                    className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 mt-0.5"
                                    style={{
                                      backgroundColor: hexToRgba(msg.authorColor, 20, '245, 158, 11'),
                                      color: msg.authorColor,
                                    }}
                                  >
                                    {initialChar}
                                  </span>
                                  <div className="min-w-0 flex-1 space-y-1">
                                    <div className="flex items-center justify-between gap-2 text-xs">
                                      <div className="min-w-0 flex items-center gap-1.5 truncate">
                                        <span
                                          className="font-semibold truncate"
                                          style={{ color: msg.authorColor }}
                                        >
                                          {msg.author}
                                        </span>
                                        {msg.highlightLabel && (
                                          <span className="font-mono text-[11px] text-amber-300 shrink-0">
                                            · {msg.highlightLabel}
                                          </span>
                                        )}
                                      </div>
                                      <span className="font-mono tabular-nums text-[11px] text-slate-500 shrink-0">
                                        {formatTime(msg.timestamp)}
                                      </span>
                                    </div>
                                    <div className="text-xs text-slate-200 leading-snug">
                                      <MessageContent segments={msg.segments} />
                                    </div>
                                  </div>
                                </button>
                              );
                            })
                          )}
                        </div>
                      </section>

                      {/* Bottom Right: Subscriptions & Memberships */}
                      <section className="flex-1 min-h-0 flex flex-col">
                        <div className="px-4 py-2.5 border-b border-white/[0.06] bg-[#0C0F14] flex items-center justify-between text-xs shrink-0">
                          <span className="inline-flex items-center gap-2 font-semibold text-slate-200 tracking-wide">
                            <Award className="w-3.5 h-3.5 text-[#53FC18]" />
                            Abonelikler & Üyelikler
                          </span>
                          <span className="font-mono tabular-nums text-slate-400">
                            {subAndMembershipMessages.length}
                          </span>
                        </div>
                        <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-white/[0.05]">
                          {subAndMembershipMessages.length === 0 ? (
                            <div className="h-full min-h-[140px] flex items-center justify-center p-6 text-center text-xs text-slate-500">
                              Henüz abonelik veya kanal üyeliği yok.
                            </div>
                          ) : (
                            subAndMembershipMessages.map((msg) => {
                              const isPinned = state.pinnedMessage?.id === msg.id;
                              const initialChar = (msg.author.trim()[0] || '?').toUpperCase();
                              return (
                                <button
                                  key={msg.id}
                                  type="button"
                                  onClick={() => handleTogglePin(msg)}
                                  className={`w-full text-left px-4 py-2.5 flex items-start gap-2.5 transition-colors hover:bg-white/[0.04] ${
                                    isPinned ? 'bg-[#53FC18]/[0.08]' : ''
                                  }`}
                                >
                                  <span
                                    aria-hidden="true"
                                    className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 mt-0.5"
                                    style={{
                                      backgroundColor: hexToRgba(msg.authorColor, 20, '83, 252, 24'),
                                      color: msg.authorColor,
                                    }}
                                  >
                                    {initialChar}
                                  </span>
                                  <div className="min-w-0 flex-1 space-y-1">
                                    <div className="flex items-center justify-between gap-2 text-xs">
                                      <div className="min-w-0 flex items-center gap-1.5 truncate">
                                        {msg.badges.length > 0 && (
                                          <ChatBadges
                                            badges={msg.badges}
                                            iconSizeClass="w-3.5 h-3.5"
                                            textClass="font-mono text-slate-400"
                                          />
                                        )}
                                        <span
                                          className="font-semibold truncate"
                                          style={{ color: msg.authorColor }}
                                        >
                                          {msg.author}
                                        </span>
                                        {msg.highlightLabel && (
                                          <span className="font-mono text-[11px] text-[#53FC18] shrink-0">
                                            · {msg.highlightLabel}
                                          </span>
                                        )}
                                      </div>
                                      <span className="font-mono tabular-nums text-[11px] text-slate-500 shrink-0">
                                        {formatTime(msg.timestamp)}
                                      </span>
                                    </div>
                                    <div className="text-xs text-slate-300 leading-snug">
                                      <MessageContent segments={msg.segments} />
                                    </div>
                                  </div>
                                </button>
                              );
                            })
                          )}
                        </div>
                      </section>
                    </div>
                  </div>
                </>
              ) : (
                <>
                  {/* Independent Scrollable Messages Stream */}
                  <div
                    ref={feedScrollRef}
                    onScroll={handleFeedScroll}
                    className="flex-1 min-h-0 overflow-y-auto divide-y divide-white/[0.05]"
                  >
                    {loading ? (
                      <div className="p-6 space-y-3">
                        <div className="h-10 rounded-lg bg-white/[0.04] animate-pulse" />
                        <div className="h-10 rounded-lg bg-white/[0.04] animate-pulse" />
                        <div className="h-10 rounded-lg bg-white/[0.04] animate-pulse" />
                      </div>
                    ) : filteredMessages.length === 0 ? (
                      <div className="h-full min-h-[340px] flex items-center justify-center p-8">
                        <div className="max-w-md text-center space-y-2.5">
                          <h3 className="text-base font-semibold text-white">
                            {activeTab === 'events'
                              ? 'Henüz destek veya abonelik etkinliği yok'
                              : questionsOnly
                                ? 'Eşleşen soru mesajı bulunamadı'
                                : 'Henüz sohbet mesajı yok'}
                          </h3>
                          <p className="text-sm text-slate-400 leading-relaxed">
                            {activeTab === 'events'
                              ? 'Kick abonelikleri, hediye abonelikler ve YouTube Super Chat / üyelik bildirimleri burada toplanır.'
                              : questionsOnly
                                ? 'İçinde soru işareti veya kanal etiketi geçen mesajlar burada listelenir.'
                                : 'Sol panelden bir Kick kanalı veya YouTube canlı yayını bağlayın. Yayın dışıyken OBS kurulumunu denemek için alttaki Test Et butonunu kullanabilirsiniz.'}
                          </p>
                        </div>
                      </div>
                    ) : (
                      filteredMessages.map((msg) => {
                        const isPinned = state.pinnedMessage?.id === msg.id;
                        const isQueued = queuedIdSet.has(msg.id);
                        const isQuestion =
                          state.chatFilterSettings.highlightQuestions &&
                          isQuestionMessage(msg, channelHints);
                        return (
                          <div
                            key={msg.id}
                            className={`w-full px-5 py-3 flex items-start justify-between gap-4 transition-colors hover:bg-white/[0.03] ${
                              isPinned
                                ? 'bg-[#53FC18]/[0.07]'
                                : msg.eventType
                                  ? 'bg-amber-500/[0.04]'
                                  : isQuestion
                                    ? 'bg-sky-500/[0.05]'
                                    : ''
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => handleTogglePin(msg)}
                              className="min-w-0 flex-1 text-left space-y-1 focus-visible:outline-none"
                            >
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                                <span className="font-mono tabular-nums text-slate-500">
                                  {formatTime(msg.timestamp)}
                                </span>
                                <span className="text-slate-600" aria-hidden="true">
                                  ·
                                </span>
                                <span
                                  className={`font-mono font-medium ${
                                    msg.platform === 'kick' ? 'text-[#53FC18]' : 'text-red-400'
                                  }`}
                                >
                                  {msg.platform === 'kick' ? 'Kick' : 'YouTube'}
                                </span>
                                <span className="text-slate-600" aria-hidden="true">
                                  ·
                                </span>
                                {msg.badges.length > 0 && (
                                  <ChatBadges
                                    badges={msg.badges}
                                    iconSizeClass="w-4 h-4"
                                    textClass="font-mono text-slate-400"
                                  />
                                )}
                                <span className="font-semibold" style={{ color: msg.authorColor }}>
                                  {msg.author}
                                </span>
                                {msg.highlightLabel && (
                                  <span className="font-mono text-amber-300">
                                    · {msg.highlightLabel}
                                  </span>
                                )}
                                {isQuestion && !msg.highlightLabel && (
                                  <span className="font-mono text-sky-300">· Soru</span>
                                )}
                              </div>

                              <div className="text-sm text-slate-200">
                                <MessageContent segments={msg.segments} />
                              </div>
                            </button>

                            <div className="flex items-center gap-1.5 shrink-0 self-center">
                              <button
                                type="button"
                                onClick={() =>
                                  isQueued ? handleRemoveFromQueue(msg.id) : handleAddToQueue(msg)
                                }
                                title={isQueued ? 'Sıradan çıkar' : 'Soru kuyruğuna ekle'}
                                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                                  isQueued
                                    ? 'bg-sky-500/15 text-sky-300 hover:bg-sky-500/25'
                                    : 'text-slate-400 hover:text-slate-100 hover:bg-white/10'
                                }`}
                              >
                                <ListPlus className="w-3.5 h-3.5" />
                                {isQueued ? 'Sırada' : 'Sıra'}
                              </button>

                              <button
                                type="button"
                                onClick={() => handleTogglePin(msg)}
                                className={`px-2 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                                  isPinned
                                    ? 'text-[#53FC18] bg-[#53FC18]/10 hover:bg-[#53FC18]/20'
                                    : 'text-slate-400 hover:text-white hover:bg-white/10'
                                }`}
                              >
                                {isPinned ? 'Yayında · Kaldır' : 'Soru Yansıt'}
                              </button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>

                  {userScrolledAway && filteredMessages.length > 0 && (
                    <div className="absolute bottom-5 right-6 z-10">
                      <button
                        type="button"
                        onClick={jumpToNewest}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#181D27] border border-white/15 text-white shadow-lg hover:bg-[#222938] transition-colors"
                      >
                        {sortOrder === 'newest-first' ? (
                          <ArrowUp className="w-3.5 h-3.5 text-[#53FC18]" />
                        ) : (
                          <ArrowDown className="w-3.5 h-3.5 text-[#53FC18]" />
                        )}
                        En Yeni Mesajlara Dön
                      </button>
                    </div>
                  )}
                </>
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
