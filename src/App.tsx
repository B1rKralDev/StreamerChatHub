/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ChatOverlayPage } from './pages/ChatOverlayPage';
import { DashboardPage } from './pages/DashboardPage';
import { OverlayPage } from './pages/OverlayPage';
import { StatsOverlayPage } from './pages/StatsOverlayPage';

export default function App() {
  const pathname = typeof window !== 'undefined' ? window.location.pathname : '/';

  if (pathname === '/stats-overlay/kick' || pathname.startsWith('/stats-overlay/kick/')) {
    return <StatsOverlayPage platformFilter="kick" />;
  }
  if (pathname === '/stats-overlay/youtube' || pathname.startsWith('/stats-overlay/youtube/')) {
    return <StatsOverlayPage platformFilter="youtube" />;
  }
  if (pathname === '/stats-overlay' || pathname.startsWith('/stats-overlay/')) {
    return <StatsOverlayPage platformFilter="all" />;
  }

  if (pathname === '/chat-overlay/kick' || pathname.startsWith('/chat-overlay/kick/')) {
    return <ChatOverlayPage platformFilter="kick" />;
  }
  if (pathname === '/chat-overlay/youtube' || pathname.startsWith('/chat-overlay/youtube/')) {
    return <ChatOverlayPage platformFilter="youtube" />;
  }
  if (pathname === '/chat-overlay' || pathname.startsWith('/chat-overlay/')) {
    return <ChatOverlayPage platformFilter="all" />;
  }

  if (pathname === '/overlay' || pathname.startsWith('/overlay/')) {
    return <OverlayPage />;
  }

  return <DashboardPage />;
}
