import { type CSSProperties, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type {
  ChatFilterSettings,
  ChatMessage,
  ChatOverlaySettings,
  OverlayPlatformFilter,
} from '../shared/types';
import {
  hexToRgba,
  resolveOverlayFontFamily,
  shouldFilterChatMessage,
} from '../utils/overlayStyle';
import { ChatBadges } from './ChatBadges';
import { MessageContent } from './MessageContent';

interface ChatFeedOverlayProps {
  messages: ChatMessage[];
  settings: ChatOverlaySettings;
  filterSettings?: ChatFilterSettings;
  platformFilter?: OverlayPlatformFilter;
  compactPreview?: boolean;
}

export function ChatFeedOverlay({
  messages,
  settings,
  filterSettings,
  platformFilter = 'all',
  compactPreview = false,
}: ChatFeedOverlayProps) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (settings.hideAfterSeconds <= 0) return;
    const interval = window.setInterval(() => {
      setNow(Date.now());
    }, 1000);
    return () => window.clearInterval(interval);
  }, [settings.hideAfterSeconds]);

  const visibleMessages = messages
    .filter((msg) => {
      if (platformFilter !== 'all' && msg.platform !== platformFilter) return false;
      if (shouldFilterChatMessage(msg, filterSettings)) return false;
      if (settings.hideAfterSeconds <= 0) return true;
      return now - msg.timestamp < settings.hideAfterSeconds * 1000;
    })
    .slice(-settings.maxMessages);

  const fontClass =
    settings.fontSize === 'xs'
      ? 'text-xs leading-snug'
      : settings.fontSize === 'sm'
        ? 'text-sm leading-snug'
        : settings.fontSize === 'lg'
          ? 'text-lg leading-snug'
          : 'text-[15px] leading-snug';

  const emoteClass =
    settings.fontSize === 'xs'
      ? 'h-3.5 w-3.5'
      : settings.fontSize === 'sm'
        ? 'h-4 w-4'
        : settings.fontSize === 'lg'
          ? 'h-6 w-6'
          : 'h-5 w-5';

  const badgeIconClass =
    settings.fontSize === 'xs'
      ? 'w-3.5 h-3.5'
      : settings.fontSize === 'sm'
        ? 'w-4 h-4'
        : settings.fontSize === 'lg'
          ? 'w-5 h-5'
          : 'w-4 h-4';

  const compactSpacing = settings.fontSize === 'xs' || settings.fontSize === 'sm';
  const opacity = settings.bgOpacity ?? 82;
  const accent = settings.accentColor || '#53FC18';

  const rowClass =
    settings.theme === 'dark-glass'
      ? `${compactSpacing ? 'px-2.5 py-1' : 'px-3 py-1.5'} rounded-lg border ${
          opacity > 12 ? 'backdrop-blur-sm shadow-lg shadow-black/40' : 'drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)]'
        }`
      : settings.theme === 'kick-emerald'
        ? `${compactSpacing ? 'px-2.5 py-1' : 'px-3 py-1.5'} rounded-lg border ${
            opacity > 12 ? 'backdrop-blur-sm shadow-lg shadow-black/40' : 'drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)]'
          }`
        : 'px-1 py-0.5 drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)]';

  const rowStyle: CSSProperties =
    settings.theme === 'dark-glass'
      ? {
          backgroundColor: hexToRgba('#0B0E14', opacity, '11, 14, 20'),
          borderColor: `rgba(255, 255, 255, ${opacity > 10 ? 0.1 : 0})`,
        }
      : settings.theme === 'kick-emerald'
        ? {
            backgroundColor: hexToRgba('#09120B', opacity, '9, 18, 11'),
            borderColor: hexToRgba(accent, opacity > 10 ? 32 : 0, '83, 252, 24'),
          }
        : {};

  const gapClass = compactSpacing ? 'gap-1' : 'gap-1.5';
  const alignClass = settings.align === 'right' ? 'items-end text-right' : 'items-start text-left';

  const containerStyle: CSSProperties = {
    fontFamily: resolveOverlayFontFamily(settings.fontFamily || 'plus-jakarta'),
    maxWidth: compactPreview ? '100%' : `${settings.maxWidth || 460}px`,
  };

  const anim = settings.animation || 'slide-up';
  const motionInitial =
    anim === 'slide-side'
      ? { opacity: 0, x: settings.align === 'right' ? 18 : -18 }
      : anim === 'fade'
        ? { opacity: 0 }
        : { opacity: 0, y: 10 };
  const motionAnimate =
    anim === 'slide-side'
      ? { opacity: 1, x: 0 }
      : anim === 'fade'
        ? { opacity: 1 }
        : { opacity: 1, y: 0 };
  const motionExit =
    anim === 'slide-side'
      ? { opacity: 0, x: settings.align === 'right' ? 12 : -12 }
      : anim === 'fade'
        ? { opacity: 0 }
        : { opacity: 0, y: -8 };

  const renderRowInner = (msg: ChatMessage) => (
    <>
      {settings.showPlatform && platformFilter === 'all' && (
        <span
          className={`inline-block mr-1.5 font-mono text-[0.75em] font-semibold align-baseline ${
            msg.platform === 'youtube' ? 'text-red-400' : ''
          }`}
          style={msg.platform === 'kick' ? { color: accent } : undefined}
        >
          {msg.platform === 'kick' ? 'KICK' : 'YT'}
        </span>
      )}

      {settings.showBadges && msg.badges.length > 0 && (
        <span className="inline-block mr-1.5 align-middle">
          <ChatBadges
            badges={msg.badges}
            iconSizeClass={badgeIconClass}
            textClass="font-mono text-[0.75em] text-slate-300"
          />
        </span>
      )}

      <span className="font-semibold mr-1.5" style={{ color: msg.authorColor }}>
        {msg.author}:
      </span>

      <span className="text-white">
        <MessageContent segments={msg.segments} emoteSizeClass={emoteClass} />
      </span>
    </>
  );

  if (anim === 'none') {
    return (
      <div
        style={containerStyle}
        className={`w-full flex flex-col justify-end ${gapClass} ${alignClass}`}
      >
        {visibleMessages.map((msg) => (
          <div key={msg.id} style={rowStyle} className={`max-w-full break-words ${fontClass} ${rowClass}`}>
            {renderRowInner(msg)}
          </div>
        ))}
      </div>
    );
  }

  return (
    <div
      style={containerStyle}
      className={`w-full flex flex-col justify-end ${gapClass} ${alignClass}`}
    >
      <AnimatePresence initial={false}>
        {visibleMessages.map((msg) => (
          <motion.div
            key={msg.id}
            layout
            initial={motionInitial}
            animate={motionAnimate}
            exit={motionExit}
            transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
            style={rowStyle}
            className={`max-w-full break-words ${fontClass} ${rowClass}`}
          >
            {renderRowInner(msg)}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
