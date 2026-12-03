import { useEffect } from 'react';
import { ChatFeedOverlay } from '../components/ChatFeedOverlay';
import { useHubSocket } from '../hooks/useHubSocket';
import type { OverlayPlatformFilter } from '../shared/types';

interface ChatOverlayPageProps {
  platformFilter?: OverlayPlatformFilter;
}

export function ChatOverlayPage({ platformFilter = 'all' }: ChatOverlayPageProps) {
  const { state } = useHubSocket();

  useEffect(() => {
    document.documentElement.classList.add('obs-overlay-mode');
    return () => {
      document.documentElement.classList.remove('obs-overlay-mode');
    };
  }, []);

  const justifyClass =
    state.chatOverlaySettings.align === 'right' ? 'justify-end' : 'justify-start';

  return (
    <main
      className={`w-screen h-screen bg-transparent overflow-hidden flex items-end p-6 ${justifyClass}`}
    >
      <ChatFeedOverlay
        messages={state.messages}
        settings={state.chatOverlaySettings}
        filterSettings={state.chatFilterSettings}
        platformFilter={platformFilter}
      />
    </main>
  );
}
