import type { CSSProperties } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type { ChatMessage, OverlaySettings } from '../shared/types';
import { hexToRgba, resolveOverlayFontFamily } from '../utils/overlayStyle';
import { ChatBadges } from './ChatBadges';
import { MessageContent } from './MessageContent';

interface OverlayCardProps {
  message: ChatMessage | null;
  settings: OverlaySettings;
  compact?: boolean;
}

export function OverlayCard({ message, settings, compact = false }: OverlayCardProps) {
  const sizeStyles = compact
    ? {
        wrapper: 'px-3 py-2 rounded-lg',
        author: 'text-[11px] font-semibold',
        body: 'text-xs',
        emote: 'h-4 w-4',
        badgeIcon: 'w-3.5 h-3.5',
      }
    : settings.fontSize === 'xs'
      ? {
          wrapper: 'px-3 py-2 rounded-lg',
          author: 'text-xs font-semibold',
          body: 'text-xs',
          emote: 'h-4 w-4',
          badgeIcon: 'w-3.5 h-3.5',
        }
      : settings.fontSize === 'sm'
        ? {
            wrapper: 'px-3.5 py-2.5 rounded-xl',
            author: 'text-xs font-semibold',
            body: 'text-sm',
            emote: 'h-4 w-4',
            badgeIcon: 'w-3.5 h-3.5',
          }
        : settings.fontSize === 'lg'
          ? {
              wrapper: 'px-5 py-3.5 rounded-xl',
              author: 'text-base font-semibold',
              body: 'text-lg',
              emote: 'h-6 w-6',
              badgeIcon: 'w-4 h-4',
            }
          : {
              wrapper: 'px-4 py-3 rounded-xl',
              author: 'text-sm font-semibold',
              body: 'text-[15px]',
              emote: 'h-5 w-5',
              badgeIcon: 'w-4 h-4',
            };

  const opacity = settings.bgOpacity ?? 95;
  const accent = settings.accentColor || '#53FC18';
  const maxWidthPx = settings.maxWidth || 420;

  const cardSurfaceStyle: CSSProperties = {
    fontFamily: resolveOverlayFontFamily(settings.fontFamily || 'plus-jakarta'),
    maxWidth: compact ? 'min(72%, 340px)' : `min(calc(100vw - 4rem), ${maxWidthPx}px)`,
    backgroundColor:
      settings.theme === 'clean-light'
        ? hexToRgba('#FFFFFF', opacity, '255, 255, 255')
        : settings.theme === 'kick-emerald'
          ? hexToRgba('#0B120D', opacity, '11, 18, 13')
          : hexToRgba('#0F131A', opacity, '15, 19, 26'),
    borderColor:
      settings.theme === 'kick-emerald'
        ? hexToRgba(accent, 42, '83, 252, 24')
        : settings.theme === 'clean-light'
          ? 'rgba(226, 232, 240, 0.9)'
          : 'rgba(255, 255, 255, 0.14)',
  };

  const textToneClass =
    settings.theme === 'clean-light' ? 'text-slate-900' : 'text-slate-100';
  const shadowClass =
    opacity > 12
      ? settings.theme === 'clean-light'
        ? 'backdrop-blur-md shadow-2xl shadow-black/25'
        : 'backdrop-blur-md shadow-2xl shadow-black/60'
      : 'drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]';

  const metaMuted =
    settings.theme === 'clean-light' ? 'text-slate-500' : 'text-slate-400';

  return (
    <AnimatePresence mode="wait">
      {message && (
        <motion.div
          key={message.id}
          initial={{ opacity: 0, y: 14, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 10, scale: 0.98 }}
          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          style={cardSurfaceStyle}
          className={`w-fit max-w-full break-words border ${sizeStyles.wrapper} ${textToneClass} ${shadowClass}`}
        >
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mb-1.5">
            {settings.showPlatform && (
              <>
                <span
                  className={`text-xs font-mono font-semibold tracking-tight ${
                    message.platform === 'youtube'
                      ? settings.theme === 'clean-light'
                        ? 'text-red-600'
                        : 'text-red-400'
                      : ''
                  }`}
                  style={
                    message.platform === 'kick'
                      ? {
                          color:
                            settings.theme === 'clean-light' && accent.toUpperCase() === '#53FC18'
                              ? '#15803D'
                              : accent,
                        }
                      : undefined
                  }
                >
                  {message.platform === 'kick' ? 'KICK' : 'YOUTUBE'}
                </span>
                <span className={`text-xs ${metaMuted}`} aria-hidden="true">
                  ·
                </span>
              </>
            )}

            {settings.showBadges && message.badges.length > 0 && (
              <ChatBadges
                badges={message.badges}
                iconSizeClass={sizeStyles.badgeIcon}
                textClass={`text-[11px] font-mono ${metaMuted}`}
              />
            )}

            <span
              className={sizeStyles.author}
              style={{
                color:
                  settings.theme === 'clean-light' && message.authorColor === '#53FC18'
                    ? '#15803D'
                    : message.authorColor,
              }}
            >
              {message.author}
            </span>

            {message.highlightLabel && (
              <span
                className="text-[11px] font-mono"
                style={{
                  color:
                    settings.theme === 'clean-light' && accent.toUpperCase() === '#53FC18'
                      ? '#15803D'
                      : accent,
                }}
              >
                · {message.highlightLabel}
              </span>
            )}
          </div>

          <div className={sizeStyles.body}>
            <MessageContent segments={message.segments} emoteSizeClass={sizeStyles.emote} />
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
