export type Platform = 'kick' | 'youtube';

export type ConnectionStatus = 'idle' | 'connecting' | 'connected' | 'error';

export type SupportEventType = 'sub' | 'gift' | 'superchat' | 'membership';

export type MessageSegment =
  | { type: 'text'; value: string }
  | { type: 'emote'; id: string; name: string; url: string };

export type OverlayPlatformFilter = 'all' | 'kick' | 'youtube';

export interface ChatBadge {
  type: string;
  label: string;
  imageUrl?: string;
}

export interface ChatMessage {
  id: string;
  platform: Platform;
  author: string;
  authorColor: string;
  badges: ChatBadge[];
  text: string;
  segments: MessageSegment[];
  timestamp: number;
  highlightLabel?: string;
  eventType?: SupportEventType;
}

export interface PlatformConnectionState {
  platform: Platform;
  status: ConnectionStatus;
  target: string;
  channelTitle?: string;
  chatroomId?: string;
  error?: string;
  requiresChatroomId?: boolean;
  messageCount: number;
  viewerCount?: number | null;
  likeCount?: number | null;
}

export type OverlayPosition = 'bottom-left' | 'bottom-center' | 'top-left';
export type OverlayFontSize = 'xs' | 'sm' | 'md' | 'lg';
export type OverlayTheme = 'studio-dark' | 'kick-emerald' | 'clean-light';
export type OverlayFontFamily = 'plus-jakarta' | 'inter' | 'jetbrains-mono' | 'system';
export type ChatOverlayAnimation = 'slide-up' | 'slide-side' | 'fade' | 'none';

export interface OverlaySettings {
  position: OverlayPosition;
  fontSize: OverlayFontSize;
  theme: OverlayTheme;
  showPlatform: boolean;
  showBadges: boolean;
  autoHideSeconds: number;
  bgOpacity: number;
  accentColor: string;
  fontFamily: OverlayFontFamily;
  maxWidth: number;
}

export type ChatOverlayTheme = 'transparent-shadow' | 'dark-glass' | 'kick-emerald';
export type ChatOverlayAlign = 'left' | 'right';

export interface ChatOverlaySettings {
  maxMessages: number;
  fontSize: OverlayFontSize;
  theme: ChatOverlayTheme;
  align: ChatOverlayAlign;
  showPlatform: boolean;
  showBadges: boolean;
  hideAfterSeconds: number;
  bgOpacity: number;
  maxWidth: number;
  animation: ChatOverlayAnimation;
  accentColor: string;
  fontFamily: OverlayFontFamily;
}

export type StatsOverlayPosition = 'top-right' | 'top-left' | 'bottom-right' | 'bottom-left';
export type StatsOverlayTheme = 'studio-dark' | 'kick-emerald' | 'transparent-shadow';

export interface StatsOverlaySettings {
  position: StatsOverlayPosition;
  theme: StatsOverlayTheme;
  showViewers: boolean;
  showLikes: boolean;
  showPlatformBreakdown: boolean;
  bgOpacity: number;
  accentColor: string;
  fontFamily: OverlayFontFamily;
}

export interface ChatFilterSettings {
  hideCommands: boolean;
  hideBots: boolean;
  applyFilterToDashboard: boolean;
  highlightQuestions: boolean;
}

export interface SoundSettings {
  enabled: boolean;
  volume: number;
}

export interface SavedTargets {
  kickTarget: string;
  kickChatroomId: string;
  youtubeTarget: string;
}

export interface HubStateSnapshot {
  localPort: number;
  connections: Record<Platform, PlatformConnectionState>;
  messages: ChatMessage[];
  pinnedMessage: ChatMessage | null;
  pinnedQueue: ChatMessage[];
  overlaySettings: OverlaySettings;
  chatOverlaySettings: ChatOverlaySettings;
  statsOverlaySettings: StatsOverlaySettings;
  chatFilterSettings: ChatFilterSettings;
  soundSettings: SoundSettings;
  savedTargets: SavedTargets;
}

export type WsServerEvent =
  | { type: 'state:init'; payload: HubStateSnapshot }
  | { type: 'chat:message'; payload: ChatMessage }
  | { type: 'chat:delete'; payload: { id: string } }
  | { type: 'chat:clear' }
  | { type: 'connection:update'; payload: PlatformConnectionState }
  | { type: 'overlay:pinned'; payload: ChatMessage | null }
  | { type: 'overlay:queue'; payload: ChatMessage[] }
  | { type: 'overlay:settings'; payload: OverlaySettings }
  | { type: 'chat-overlay:settings'; payload: ChatOverlaySettings }
  | { type: 'stats-overlay:settings'; payload: StatsOverlaySettings }
  | { type: 'chat-filter:settings'; payload: ChatFilterSettings }
  | { type: 'sound:settings'; payload: SoundSettings };
