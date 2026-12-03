import { useEffect, useRef, useState } from 'react';
import type { ChatMessage, HubStateSnapshot, WsServerEvent } from '../shared/types';

const INITIAL_STATE: HubStateSnapshot = {
  localPort: 3000,
  connections: {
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
  },
  messages: [],
  pinnedMessage: null,
  pinnedQueue: [],
  overlaySettings: {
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
  },
  chatOverlaySettings: {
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
  },
  statsOverlaySettings: {
    position: 'top-right',
    theme: 'studio-dark',
    showViewers: true,
    showLikes: true,
    showPlatformBreakdown: false,
    bgOpacity: 92,
    accentColor: '#53FC18',
    fontFamily: 'plus-jakarta',
  },
  chatFilterSettings: {
    hideCommands: true,
    hideBots: true,
    applyFilterToDashboard: false,
    highlightQuestions: true,
  },
  soundSettings: {
    enabled: true,
    volume: 45,
  },
  savedTargets: {
    kickTarget: '',
    kickChatroomId: '',
    youtubeTarget: '',
  },
};

export function useHubSocket(options?: { onSupportEvent?: (msg: ChatMessage) => void }) {
  const [state, setState] = useState<HubStateSnapshot>(INITIAL_STATE);
  const [socketConnected, setSocketConnected] = useState(false);
  const [loading, setLoading] = useState(true);
  const reconnectTimerRef = useRef<number | null>(null);
  const attemptRef = useRef(0);
  const onSupportEventRef = useRef(options?.onSupportEvent);
  onSupportEventRef.current = options?.onSupportEvent;

  useEffect(() => {
    let disposed = false;
    let socket: WebSocket | null = null;

    const applyEvent = (event: WsServerEvent) => {
      switch (event.type) {
        case 'state:init':
          setState(event.payload);
          setLoading(false);
          break;
        case 'chat:message':
          if (event.payload.eventType) {
            onSupportEventRef.current?.(event.payload);
          }
          setState((prev) => {
            if (prev.messages.some((m) => m.id === event.payload.id)) {
              return prev;
            }
            const nextMessages = [...prev.messages, event.payload].slice(-200);
            return { ...prev, messages: nextMessages };
          });
          break;
        case 'chat:delete':
          setState((prev) => ({
            ...prev,
            messages: prev.messages.filter((m) => m.id !== event.payload.id),
          }));
          break;
        case 'chat:clear':
          setState((prev) => ({ ...prev, messages: [] }));
          break;
        case 'connection:update':
          setState((prev) => ({
            ...prev,
            connections: {
              ...prev.connections,
              [event.payload.platform]: event.payload,
            },
          }));
          break;
        case 'overlay:pinned':
          setState((prev) => ({ ...prev, pinnedMessage: event.payload }));
          break;
        case 'overlay:queue':
          setState((prev) => ({ ...prev, pinnedQueue: event.payload }));
          break;
        case 'overlay:settings':
          setState((prev) => ({ ...prev, overlaySettings: event.payload }));
          break;
        case 'chat-overlay:settings':
          setState((prev) => ({ ...prev, chatOverlaySettings: event.payload }));
          break;
        case 'stats-overlay:settings':
          setState((prev) => ({ ...prev, statsOverlaySettings: event.payload }));
          break;
        case 'chat-filter:settings':
          setState((prev) => ({ ...prev, chatFilterSettings: event.payload }));
          break;
        case 'sound:settings':
          setState((prev) => ({ ...prev, soundSettings: event.payload }));
          break;
      }
    };

    const connect = () => {
      if (disposed) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws`;
      socket = new WebSocket(wsUrl);

      socket.onopen = () => {
        if (disposed) return;
        attemptRef.current = 0;
        setSocketConnected(true);
      };

      socket.onmessage = (msgEvent) => {
        try {
          const parsed = JSON.parse(String(msgEvent.data)) as WsServerEvent;
          applyEvent(parsed);
        } catch {
          // ignore invalid JSON frames
        }
      };

      socket.onclose = () => {
        if (disposed) return;
        setSocketConnected(false);
        attemptRef.current += 1;
        const delay = Math.min(8000, 1000 * attemptRef.current);
        reconnectTimerRef.current = window.setTimeout(connect, delay);
      };

      socket.onerror = () => {
        socket?.close();
      };
    };

    fetch('/api/state')
      .then((res) => (res.ok ? res.json() : null))
      .then((snapshot: HubStateSnapshot | null) => {
        if (!disposed && snapshot) {
          setState(snapshot);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!disposed) setLoading(false);
      });

    connect();

    return () => {
      disposed = true;
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
      }
      socket?.close();
    };
  }, []);

  return { state, socketConnected, loading };
}
