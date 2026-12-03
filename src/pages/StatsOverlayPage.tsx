import { useEffect } from 'react';
import { StatsOverlayWidget } from '../components/StatsOverlayWidget';
import { useHubSocket } from '../hooks/useHubSocket';
import type { OverlayPlatformFilter } from '../shared/types';

interface StatsOverlayPageProps {
  platformFilter?: OverlayPlatformFilter;
}

export function StatsOverlayPage({ platformFilter = 'all' }: StatsOverlayPageProps) {
  const { state } = useHubSocket();

  useEffect(() => {
    document.documentElement.classList.add('obs-overlay-mode');
    return () => {
      document.documentElement.classList.remove('obs-overlay-mode');
    };
  }, []);

  const positionClass =
    state.statsOverlaySettings.position === 'top-left'
      ? 'items-start justify-start pt-8 pl-8'
      : state.statsOverlaySettings.position === 'bottom-left'
        ? 'items-end justify-start pb-8 pl-8'
        : state.statsOverlaySettings.position === 'bottom-right'
          ? 'items-end justify-end pb-8 pr-8'
          : 'items-start justify-end pt-8 pr-8';

  return (
    <main className={`w-screen h-screen bg-transparent overflow-hidden flex ${positionClass}`}>
      <StatsOverlayWidget
        connections={state.connections}
        settings={state.statsOverlaySettings}
        platformFilter={platformFilter}
      />
    </main>
  );
}
