import fs from 'fs';
import path from 'path';
import type {
  ChatFilterSettings,
  ChatMessage,
  ChatOverlayAlign,
  ChatOverlayAnimation,
  ChatOverlaySettings,
  ChatOverlayTheme,
  HubStateSnapshot,
  OverlayFontFamily,
  OverlayFontSize,
  OverlayPosition,
  OverlaySettings,
  OverlayTheme,
  Platform,
  PlatformConnectionState,
  SavedTargets,
  SoundSettings,
  StatsOverlayPosition,
  StatsOverlaySettings,
  StatsOverlayTheme,
  WsServerEvent,
} from '../shared/types.ts';

const MAX_MESSAGES = 200;
const MAX_QUEUE = 25;
const CONFIG_FILE_PATH = path.resolve(process.cwd(), 'streamerchathub-config.json');

const VALID_POSITIONS: OverlayPosition[] = ['bottom-left', 'bottom-center', 'top-left'];
const VALID_FONT_SIZES: OverlayFontSize[] = ['xs', 'sm', 'md', 'lg'];
const VALID_FONT_FAMILIES: OverlayFontFamily[] = ['plus-jakarta', 'inter', 'jetbrains-mono', 'system'];
const VALID_CHAT_ANIMATIONS: ChatOverlayAnimation[] = ['slide-up', 'slide-side', 'fade', 'none'];
const VALID_OVERLAY_THEMES: OverlayTheme[] = ['studio-dark', 'kick-emerald', 'clean-light'];
const VALID_CHAT_THEMES: ChatOverlayTheme[] = ['transparent-shadow', 'dark-glass', 'kick-emerald'];
const VALID_CHAT_ALIGNS: ChatOverlayAlign[] = ['left', 'right'];
const VALID_STATS_POSITIONS: StatsOverlayPosition[] = [
  'top-right',
  'top-left',
  'bottom-right',
  'bottom-left',
];
const VALID_STATS_THEMES: StatsOverlayTheme[] = [
  'studio-dark',
  'kick-emerald',
  'transparent-shadow',
];
const HEX_COLOR_PATTERN = /^#[0-9a-fA-F]{6}$/;

type BroadcastFn = (event: WsServerEvent) => void;

interface PersistedConfig {
  overlaySettings?: Partial<OverlaySettings>;
  chatOverlaySettings?: Partial<ChatOverlaySettings>;
  statsOverlaySettings?: Partial<StatsOverlaySettings>;
  chatFilterSettings?: Partial<ChatFilterSettings>;
  soundSettings?: Partial<SoundSettings>;
  savedTargets?: Partial<SavedTargets>;
}

class HubStateManager {
  private localPort = 3000;

  private connections: Record<Platform, PlatformConnectionState> = {
    kick: {
      platform: 'kick',
      status: 'idle',
      target: '',
      messageCount: 0,
      viewerCount: null,
      likeCount: null,
    },
    youtube: {
      platform: 'youtube',
      status: 'idle',
      target: '',
      messageCount: 0,
      viewerCount: null,
      likeCount: null,
    },
  };

  private messages: ChatMessage[] = [];
  private seenIds = new Set<string>();
  private pinnedMessage: ChatMessage | null = null;
  private pinnedQueue: ChatMessage[] = [];
  private autoHideTimer: NodeJS.Timeout | null = null;

  private overlaySettings: OverlaySettings = {
    position: 'bottom-left',
    fontSize: 'md',
    theme: 'studio-dark',
    showPlatform: true,
    showBadges: true,
    autoHideSeconds: 0,
    bgOpacity: 95,
    accentColor: '#53FC18',
    fontFamily: 'plus-jakarta',
    maxWidth: 420,
  };

  private chatOverlaySettings: ChatOverlaySettings = {
    maxMessages: 20,
    fontSize: 'md',
    theme: 'transparent-shadow',
    align: 'left',
    showPlatform: true,
    showBadges: true,
    hideAfterSeconds: 0,
    bgOpacity: 82,
    maxWidth: 460,
    animation: 'slide-up',
    accentColor: '#53FC18',
    fontFamily: 'plus-jakarta',
  };

  private statsOverlaySettings: StatsOverlaySettings = {
    position: 'top-right',
    theme: 'studio-dark',
    showViewers: true,
    showLikes: true,
    showPlatformBreakdown: false,
    bgOpacity: 92,
    accentColor: '#53FC18',
    fontFamily: 'plus-jakarta',
  };

  private chatFilterSettings: ChatFilterSettings = {
    hideCommands: true,
    hideBots: true,
    applyFilterToDashboard: false,
    highlightQuestions: true,
  };

  private soundSettings: SoundSettings = {
    enabled: true,
    volume: 45,
  };

  private savedTargets: SavedTargets = {
    kickTarget: '',
    kickChatroomId: '',
    youtubeTarget: '',
  };

  private broadcaster: BroadcastFn = () => {};

  constructor() {
    this.loadPersistedConfig();
  }

  private loadPersistedConfig(): void {
    try {
      if (!fs.existsSync(CONFIG_FILE_PATH)) return;
      const raw = fs.readFileSync(CONFIG_FILE_PATH, 'utf8');
      if (!raw.trim()) return;
      const parsed = JSON.parse(raw) as PersistedConfig;

      if (parsed.overlaySettings) {
        const o = parsed.overlaySettings;
        if (o.position && VALID_POSITIONS.includes(o.position)) {
          this.overlaySettings.position = o.position;
        }
        if (o.fontSize && VALID_FONT_SIZES.includes(o.fontSize)) {
          this.overlaySettings.fontSize = o.fontSize;
        }
        if (o.theme && VALID_OVERLAY_THEMES.includes(o.theme)) {
          this.overlaySettings.theme = o.theme;
        }
        if (typeof o.showPlatform === 'boolean') {
          this.overlaySettings.showPlatform = o.showPlatform;
        }
        if (typeof o.showBadges === 'boolean') {
          this.overlaySettings.showBadges = o.showBadges;
        }
        if (typeof o.autoHideSeconds === 'number' && Number.isFinite(o.autoHideSeconds)) {
          this.overlaySettings.autoHideSeconds = Math.max(0, Math.min(120, Math.round(o.autoHideSeconds)));
        }
        if (typeof o.bgOpacity === 'number' && Number.isFinite(o.bgOpacity)) {
          this.overlaySettings.bgOpacity = Math.max(0, Math.min(100, Math.round(o.bgOpacity)));
        }
        if (typeof o.accentColor === 'string' && HEX_COLOR_PATTERN.test(o.accentColor)) {
          this.overlaySettings.accentColor = o.accentColor;
        }
        if (o.fontFamily && VALID_FONT_FAMILIES.includes(o.fontFamily)) {
          this.overlaySettings.fontFamily = o.fontFamily;
        }
        if (typeof o.maxWidth === 'number' && Number.isFinite(o.maxWidth)) {
          this.overlaySettings.maxWidth = Math.max(260, Math.min(800, Math.round(o.maxWidth)));
        }
      }

      if (parsed.chatOverlaySettings) {
        const c = parsed.chatOverlaySettings;
        if (typeof c.maxMessages === 'number' && Number.isFinite(c.maxMessages)) {
          this.chatOverlaySettings.maxMessages = Math.max(3, Math.min(60, Math.round(c.maxMessages)));
        }
        if (c.fontSize && VALID_FONT_SIZES.includes(c.fontSize)) {
          this.chatOverlaySettings.fontSize = c.fontSize;
        }
        if (c.theme && VALID_CHAT_THEMES.includes(c.theme)) {
          this.chatOverlaySettings.theme = c.theme;
        }
        if (c.align && VALID_CHAT_ALIGNS.includes(c.align)) {
          this.chatOverlaySettings.align = c.align;
        }
        if (typeof c.showPlatform === 'boolean') {
          this.chatOverlaySettings.showPlatform = c.showPlatform;
        }
        if (typeof c.showBadges === 'boolean') {
          this.chatOverlaySettings.showBadges = c.showBadges;
        }
        if (typeof c.hideAfterSeconds === 'number' && Number.isFinite(c.hideAfterSeconds)) {
          this.chatOverlaySettings.hideAfterSeconds = Math.max(0, Math.min(120, Math.round(c.hideAfterSeconds)));
        }
        if (typeof c.bgOpacity === 'number' && Number.isFinite(c.bgOpacity)) {
          this.chatOverlaySettings.bgOpacity = Math.max(0, Math.min(100, Math.round(c.bgOpacity)));
        }
        if (typeof c.maxWidth === 'number' && Number.isFinite(c.maxWidth)) {
          this.chatOverlaySettings.maxWidth = Math.max(260, Math.min(800, Math.round(c.maxWidth)));
        }
        if (c.animation && VALID_CHAT_ANIMATIONS.includes(c.animation)) {
          this.chatOverlaySettings.animation = c.animation;
        }
        if (typeof c.accentColor === 'string' && HEX_COLOR_PATTERN.test(c.accentColor)) {
          this.chatOverlaySettings.accentColor = c.accentColor;
        }
        if (c.fontFamily && VALID_FONT_FAMILIES.includes(c.fontFamily)) {
          this.chatOverlaySettings.fontFamily = c.fontFamily;
        }
      }

      if (parsed.statsOverlaySettings) {
        const s = parsed.statsOverlaySettings;
        if (s.position && VALID_STATS_POSITIONS.includes(s.position)) {
          this.statsOverlaySettings.position = s.position;
        }
        if (s.theme && VALID_STATS_THEMES.includes(s.theme)) {
          this.statsOverlaySettings.theme = s.theme;
        }
        if (typeof s.showViewers === 'boolean') {
          this.statsOverlaySettings.showViewers = s.showViewers;
        }
        if (typeof s.showLikes === 'boolean') {
          this.statsOverlaySettings.showLikes = s.showLikes;
        }
        if (typeof s.showPlatformBreakdown === 'boolean') {
          this.statsOverlaySettings.showPlatformBreakdown = s.showPlatformBreakdown;
        }
        if (typeof s.bgOpacity === 'number' && Number.isFinite(s.bgOpacity)) {
          this.statsOverlaySettings.bgOpacity = Math.max(0, Math.min(100, Math.round(s.bgOpacity)));
        }
        if (typeof s.accentColor === 'string' && HEX_COLOR_PATTERN.test(s.accentColor)) {
          this.statsOverlaySettings.accentColor = s.accentColor;
        }
        if (s.fontFamily && VALID_FONT_FAMILIES.includes(s.fontFamily)) {
          this.statsOverlaySettings.fontFamily = s.fontFamily;
        }
      }

      if (parsed.chatFilterSettings) {
        const f = parsed.chatFilterSettings;
        if (typeof f.hideCommands === 'boolean') {
          this.chatFilterSettings.hideCommands = f.hideCommands;
        }
        if (typeof f.hideBots === 'boolean') {
          this.chatFilterSettings.hideBots = f.hideBots;
        }
        if (typeof f.applyFilterToDashboard === 'boolean') {
          this.chatFilterSettings.applyFilterToDashboard = f.applyFilterToDashboard;
        }
        if (typeof f.highlightQuestions === 'boolean') {
          this.chatFilterSettings.highlightQuestions = f.highlightQuestions;
        }
      }

      if (parsed.soundSettings) {
        const snd = parsed.soundSettings;
        if (typeof snd.enabled === 'boolean') {
          this.soundSettings.enabled = snd.enabled;
        }
        if (typeof snd.volume === 'number' && Number.isFinite(snd.volume)) {
          this.soundSettings.volume = Math.max(0, Math.min(100, Math.round(snd.volume)));
        }
      }

      if (parsed.savedTargets) {
        const t = parsed.savedTargets;
        if (typeof t.kickTarget === 'string') {
          this.savedTargets.kickTarget = t.kickTarget.slice(0, 200);
        }
        if (typeof t.kickChatroomId === 'string') {
          this.savedTargets.kickChatroomId = t.kickChatroomId.replace(/\D/g, '').slice(0, 24);
        }
        if (typeof t.youtubeTarget === 'string') {
          this.savedTargets.youtubeTarget = t.youtubeTarget.slice(0, 240);
        }
      }
    } catch {
      // Ignore corrupt or unreadable config file and fall back to defaults
    }
  }

  private savePersistedConfig(): void {
    try {
      const payload: PersistedConfig = {
        overlaySettings: this.overlaySettings,
        chatOverlaySettings: this.chatOverlaySettings,
        statsOverlaySettings: this.statsOverlaySettings,
        chatFilterSettings: this.chatFilterSettings,
        soundSettings: this.soundSettings,
        savedTargets: this.savedTargets,
      };
      fs.writeFileSync(CONFIG_FILE_PATH, JSON.stringify(payload, null, 2), 'utf8');
    } catch {
      // Ignore read-only filesystem errors if any
    }
  }

  setLocalPort(port: number): void {
    this.localPort = port;
  }

  setBroadcaster(fn: BroadcastFn): void {
    this.broadcaster = fn;
  }

  getSnapshot(): HubStateSnapshot {
    return {
      localPort: this.localPort,
      connections: {
        kick: { ...this.connections.kick },
        youtube: { ...this.connections.youtube },
      },
      messages: [...this.messages],
      pinnedMessage: this.pinnedMessage,
      pinnedQueue: [...this.pinnedQueue],
      overlaySettings: { ...this.overlaySettings },
      chatOverlaySettings: { ...this.chatOverlaySettings },
      statsOverlaySettings: { ...this.statsOverlaySettings },
      chatFilterSettings: { ...this.chatFilterSettings },
      soundSettings: { ...this.soundSettings },
      savedTargets: { ...this.savedTargets },
    };
  }

  updateSavedTargets(patch: Partial<SavedTargets>): void {
    this.savedTargets = {
      kickTarget:
        typeof patch.kickTarget === 'string'
          ? patch.kickTarget.trim().slice(0, 200)
          : this.savedTargets.kickTarget,
      kickChatroomId:
        typeof patch.kickChatroomId === 'string'
          ? patch.kickChatroomId.replace(/\D/g, '').slice(0, 24)
          : this.savedTargets.kickChatroomId,
      youtubeTarget:
        typeof patch.youtubeTarget === 'string'
          ? patch.youtubeTarget.trim().slice(0, 240)
          : this.savedTargets.youtubeTarget,
    };
    this.savePersistedConfig();
  }

  updateConnection(platform: Platform, patch: Partial<PlatformConnectionState>): void {
    this.connections[platform] = {
      ...this.connections[platform],
      ...patch,
      platform,
    };
    this.broadcaster({
      type: 'connection:update',
      payload: { ...this.connections[platform] },
    });
  }

  getConnection(platform: Platform): PlatformConnectionState {
    return { ...this.connections[platform] };
  }

  addMessage(msg: ChatMessage): void {
    if (this.seenIds.has(msg.id)) {
      return;
    }

    this.seenIds.add(msg.id);
    this.messages.push(msg);

    if (this.messages.length > MAX_MESSAGES) {
      const removed = this.messages.shift();
      if (removed) {
        this.seenIds.delete(removed.id);
      }
    }

    this.connections[msg.platform] = {
      ...this.connections[msg.platform],
      messageCount: this.connections[msg.platform].messageCount + 1,
    };

    this.broadcaster({ type: 'chat:message', payload: msg });
    this.broadcaster({
      type: 'connection:update',
      payload: { ...this.connections[msg.platform] },
    });
  }

  deleteMessage(id: string): void {
    const before = this.messages.length;
    this.messages = this.messages.filter((m) => m.id !== id);
    this.seenIds.delete(id);

    if (this.pinnedMessage?.id === id) {
      this.clearPinnedMessage();
    }

    const qBefore = this.pinnedQueue.length;
    this.pinnedQueue = this.pinnedQueue.filter((m) => m.id !== id);
    if (this.pinnedQueue.length !== qBefore) {
      this.broadcaster({ type: 'overlay:queue', payload: [...this.pinnedQueue] });
    }

    if (this.messages.length !== before) {
      this.broadcaster({ type: 'chat:delete', payload: { id } });
    }
  }

  clearMessages(): void {
    this.messages = [];
    this.seenIds.clear();
    this.broadcaster({ type: 'chat:clear' });
  }

  pinMessage(messageId: string): ChatMessage | null {
    const found =
      this.messages.find((m) => m.id === messageId) ??
      this.pinnedQueue.find((m) => m.id === messageId) ??
      null;
    if (!found) {
      return null;
    }

    this.setPinnedMessage(found);
    return found;
  }

  enqueueMessage(messageId: string): ChatMessage[] | null {
    const found = this.messages.find((m) => m.id === messageId) ?? null;
    if (!found) {
      return null;
    }
    if (!this.pinnedQueue.some((m) => m.id === found.id)) {
      this.pinnedQueue = [...this.pinnedQueue, found].slice(-MAX_QUEUE);
      this.broadcaster({ type: 'overlay:queue', payload: [...this.pinnedQueue] });
    }
    return [...this.pinnedQueue];
  }

  removeFromQueue(messageId: string): ChatMessage[] {
    this.pinnedQueue = this.pinnedQueue.filter((m) => m.id !== messageId);
    this.broadcaster({ type: 'overlay:queue', payload: [...this.pinnedQueue] });
    return [...this.pinnedQueue];
  }

  clearQueue(): void {
    this.pinnedQueue = [];
    this.broadcaster({ type: 'overlay:queue', payload: [] });
  }

  nextQueuedMessage(): ChatMessage | null {
    const [next, ...rest] = this.pinnedQueue;
    if (!next) {
      this.clearPinnedMessage();
      return null;
    }
    this.pinnedQueue = rest;
    this.broadcaster({ type: 'overlay:queue', payload: [...this.pinnedQueue] });
    this.setPinnedMessage(next);
    return next;
  }

  setPinnedMessage(message: ChatMessage | null): void {
    if (this.autoHideTimer) {
      clearTimeout(this.autoHideTimer);
      this.autoHideTimer = null;
    }

    this.pinnedMessage = message;
    this.broadcaster({ type: 'overlay:pinned', payload: message });

    if (message && this.overlaySettings.autoHideSeconds > 0) {
      this.autoHideTimer = setTimeout(() => {
        this.clearPinnedMessage();
      }, this.overlaySettings.autoHideSeconds * 1000);
    }
  }

  clearPinnedMessage(): void {
    this.setPinnedMessage(null);
  }

  updateOverlaySettings(patch: Partial<OverlaySettings>): OverlaySettings {
    this.overlaySettings = {
      ...this.overlaySettings,
      ...patch,
    };

    if (this.autoHideTimer) {
      clearTimeout(this.autoHideTimer);
      this.autoHideTimer = null;
    }

    if (this.pinnedMessage && this.overlaySettings.autoHideSeconds > 0) {
      this.autoHideTimer = setTimeout(() => {
        this.clearPinnedMessage();
      }, this.overlaySettings.autoHideSeconds * 1000);
    }

    this.savePersistedConfig();
    this.broadcaster({
      type: 'overlay:settings',
      payload: { ...this.overlaySettings },
    });

    return { ...this.overlaySettings };
  }

  updateChatOverlaySettings(patch: Partial<ChatOverlaySettings>): ChatOverlaySettings {
    this.chatOverlaySettings = {
      ...this.chatOverlaySettings,
      ...patch,
    };

    this.savePersistedConfig();
    this.broadcaster({
      type: 'chat-overlay:settings',
      payload: { ...this.chatOverlaySettings },
    });

    return { ...this.chatOverlaySettings };
  }

  updateStatsOverlaySettings(patch: Partial<StatsOverlaySettings>): StatsOverlaySettings {
    this.statsOverlaySettings = {
      ...this.statsOverlaySettings,
      ...patch,
    };

    this.savePersistedConfig();
    this.broadcaster({
      type: 'stats-overlay:settings',
      payload: { ...this.statsOverlaySettings },
    });

    return { ...this.statsOverlaySettings };
  }

  updateChatFilterSettings(patch: Partial<ChatFilterSettings>): ChatFilterSettings {
    this.chatFilterSettings = {
      ...this.chatFilterSettings,
      ...patch,
    };

    this.savePersistedConfig();
    this.broadcaster({
      type: 'chat-filter:settings',
      payload: { ...this.chatFilterSettings },
    });

    return { ...this.chatFilterSettings };
  }

  updateSoundSettings(patch: Partial<SoundSettings>): SoundSettings {
    this.soundSettings = {
      ...this.soundSettings,
      ...patch,
    };

    this.savePersistedConfig();
    this.broadcaster({
      type: 'sound:settings',
      payload: { ...this.soundSettings },
    });

    return { ...this.soundSettings };
  }
}

export const hubState = new HubStateManager();
