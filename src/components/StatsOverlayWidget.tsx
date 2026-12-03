import type { CSSProperties } from 'react';
import { Eye, ThumbsUp } from 'lucide-react';
import type {
  OverlayPlatformFilter,
  Platform,
  PlatformConnectionState,
  StatsOverlaySettings,
} from '../shared/types';
import { hexToRgba, resolveOverlayFontFamily } from '../utils/overlayStyle';

interface StatsOverlayWidgetProps {
  connections: Record<Platform, PlatformConnectionState>;
  settings: StatsOverlaySettings;
  platformFilter?: OverlayPlatformFilter;
}

function formatMetric(value: number | null | undefined): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
  return new Intl.NumberFormat('tr-TR').format(value);
}

export function StatsOverlayWidget({
  connections,
  settings,
  platformFilter = 'all',
}: StatsOverlayWidgetProps) {
  const kickConn = connections.kick;
  const ytConn = connections.youtube;
  const kickViewers = kickConn.viewerCount;
  const ytViewers = ytConn.viewerCount;
  const ytLikes = ytConn.likeCount;

  const isKickActive = kickConn.status === 'connected' || kickConn.status === 'connecting';
  const isYouTubeActive =
    ytConn.status === 'connected' ||
    ytConn.status === 'connecting' ||
    typeof ytLikes === 'number';

  const showViewersBlock = settings.showViewers;
  const showLikesBlock =
    settings.showLikes &&
    (platformFilter === 'youtube' || (platformFilter === 'all' && isYouTubeActive));

  if (!showViewersBlock && !showLikesBlock) {
    return null;
  }

  const hasCombinedViewers =
    typeof kickViewers === 'number' || typeof ytViewers === 'number';
  const combinedViewers = hasCombinedViewers
    ? (kickViewers ?? 0) + (ytViewers ?? 0)
    : null;

  const singleViewerCount =
    platformFilter === 'kick'
      ? kickViewers
      : platformFilter === 'youtube'
        ? ytViewers
        : combinedViewers;

  const shouldShowCombinedBreakdown =
    platformFilter === 'all' &&
    settings.showPlatformBreakdown &&
    (isKickActive || isYouTubeActive);

  const opacity = settings.bgOpacity ?? 92;
  const accent = settings.accentColor || '#53FC18';
  const eyeColor = platformFilter === 'youtube' ? '#F87171' : accent;

  const containerClass =
    settings.theme === 'transparent-shadow'
      ? 'px-2 py-1 text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]'
      : `px-4 py-2.5 rounded-xl border text-slate-100 ${
          opacity > 12
            ? 'shadow-2xl shadow-black/50 backdrop-blur-md'
            : 'drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]'
        }`;

  const containerStyle: CSSProperties = {
    fontFamily: resolveOverlayFontFamily(settings.fontFamily || 'plus-jakarta'),
    ...(settings.theme === 'kick-emerald'
      ? {
          backgroundColor: hexToRgba('#0B120D', opacity, '11, 18, 13'),
          borderColor: hexToRgba(accent, opacity > 10 ? 38 : 0, '83, 252, 24'),
        }
      : settings.theme === 'studio-dark'
        ? {
            backgroundColor: hexToRgba('#0F131A', opacity, '15, 19, 26'),
            borderColor: `rgba(255, 255, 255, ${opacity > 10 ? 0.15 : 0})`,
          }
        : {}),
  };

  return (
    <div
      style={containerStyle}
      className={`inline-flex items-center gap-4 font-mono tabular-nums ${containerClass}`}
    >
      {showViewersBlock && (
        <div className="flex items-center gap-2 text-sm">
          <Eye className="w-4 h-4 shrink-0" style={{ color: eyeColor }} />
          {shouldShowCombinedBreakdown ? (
            <div className="flex items-center gap-2.5">
              <span>
                <span className="text-xs mr-1" style={{ color: accent }}>
                  KICK
                </span>
                <span className="font-semibold">{formatMetric(kickViewers)}</span>
              </span>
              <span className="text-slate-500" aria-hidden="true">
                ·
              </span>
              <span>
                <span className="text-xs text-red-400 mr-1">YT</span>
                <span className="font-semibold">{formatMetric(ytViewers)}</span>
              </span>
            </div>
          ) : (
            <div className="flex items-baseline gap-1.5">
              {platformFilter !== 'all' && (
                <span
                  className={`text-xs font-semibold ${
                    platformFilter === 'youtube' ? 'text-red-400' : ''
                  }`}
                  style={platformFilter === 'kick' ? { color: accent } : undefined}
                >
                  {platformFilter === 'kick' ? 'KICK' : 'YT'}
                </span>
              )}
              <span className="font-semibold text-base">{formatMetric(singleViewerCount)}</span>
              <span className="text-xs text-slate-400 font-sans">izleyici</span>
            </div>
          )}
        </div>
      )}

      {showViewersBlock && showLikesBlock && (
        <span className="text-slate-500" aria-hidden="true">
          ·
        </span>
      )}

      {showLikesBlock && (
        <div className="flex items-center gap-2 text-sm">
          <ThumbsUp className="w-4 h-4 text-red-400 shrink-0" />
          <div className="flex items-baseline gap-1.5">
            <span className="font-semibold text-base">{formatMetric(ytLikes)}</span>
            <span className="text-xs text-slate-400 font-sans">beğeni</span>
          </div>
        </div>
      )}
    </div>
  );
}
