import { useEffect } from 'react';
import { OverlayCard } from '../components/OverlayCard';
import { useHubSocket } from '../hooks/useHubSocket';

export function OverlayPage() {
  const { state } = useHubSocket();

  useEffect(() => {
    document.documentElement.classList.add('obs-overlay-mode');
    return () => {
      document.documentElement.classList.remove('obs-overlay-mode');
    };
  }, []);

  const positionClass =
    state.overlaySettings.position === 'bottom-center'
      ? 'items-end justify-center pb-12 px-8'
      : state.overlaySettings.position === 'top-left'
        ? 'items-start justify-start pt-10 pl-10 pr-8'
        : 'items-end justify-start pb-10 pl-10 pr-8';

  return (
    <main className={`w-screen h-screen flex bg-transparent overflow-hidden ${positionClass}`}>
      <OverlayCard message={state.pinnedMessage} settings={state.overlaySettings} />
    </main>
  );
}
