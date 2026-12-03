import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { execFile } from 'child_process';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { hubState } from './src/server/hubState.ts';
import { connectKick, disconnectKick } from './src/server/kick.ts';
import { connectYouTube, disconnectYouTube } from './src/server/youtube.ts';
import type {
  ChatOverlayAlign,
  ChatOverlayAnimation,
  ChatOverlayTheme,
  OverlayFontFamily,
  OverlayFontSize,
  OverlayPosition,
  OverlayTheme,
  Platform,
  StatsOverlayPosition,
  StatsOverlayTheme,
  SupportEventType,
  WsServerEvent,
} from './src/shared/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction =
  process.env.NODE_ENV === 'production' || process.argv.includes('--prod');
const shouldOpenBrowser = process.argv.includes('--open');

function openLocalBrowser(url: string): void {
  if (process.platform === 'win32') {
    execFile('cmd.exe', ['/c', 'start', '', url], { windowsHide: true }, () => {});
  } else if (process.platform === 'darwin') {
    execFile('open', [url], () => {});
  } else {
    execFile('xdg-open', [url], () => {});
  }
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  hubState.setLocalPort(PORT);

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });
  wss.on('error', () => {
    // Handled by http server error listener below
  });

  const broadcast = (event: WsServerEvent): void => {
    const serialized = JSON.stringify(event);
    for (const client of wss.clients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(serialized);
      }
    }
  };

  hubState.setBroadcaster(broadcast);

  wss.on('connection', (socket) => {
    socket.send(
      JSON.stringify({
        type: 'state:init',
        payload: hubState.getSnapshot(),
      } satisfies WsServerEvent)
    );
  });

  // --- API Routes ---
  app.get('/api/state', (_req, res) => {
    res.json(hubState.getSnapshot());
  });

  app.post('/api/connect/kick', async (req, res) => {
    const target = typeof req.body?.target === 'string' ? req.body.target : '';
    const chatroomId = typeof req.body?.chatroomId === 'string' ? req.body.chatroomId : undefined;

    try {
      await connectKick(target, chatroomId);
      hubState.updateSavedTargets({
        kickTarget: target,
        kickChatroomId: chatroomId ?? '',
      });
      res.json({ ok: true, connection: hubState.getConnection('kick') });
    } catch (err) {
      const typed = err as Error & { requiresChatroomId?: boolean };
      res.status(400).json({
        ok: false,
        error: typed.message || 'Kick bağlantısı kurulamadı.',
        requiresChatroomId: Boolean(typed.requiresChatroomId),
        connection: hubState.getConnection('kick'),
      });
    }
  });

  app.post('/api/disconnect/kick', (_req, res) => {
    disconnectKick(true);
    res.json({ ok: true, connection: hubState.getConnection('kick') });
  });

  app.post('/api/connect/youtube', async (req, res) => {
    const target = typeof req.body?.target === 'string' ? req.body.target : '';

    try {
      await connectYouTube(target);
      hubState.updateSavedTargets({ youtubeTarget: target });
      res.json({ ok: true, connection: hubState.getConnection('youtube') });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'YouTube bağlantısı kurulamadı.';
      res.status(400).json({
        ok: false,
        error: message,
        connection: hubState.getConnection('youtube'),
      });
    }
  });

  app.post('/api/disconnect/youtube', (_req, res) => {
    disconnectYouTube(true);
    res.json({ ok: true, connection: hubState.getConnection('youtube') });
  });

  app.post('/api/overlay/pin', (req, res) => {
    const messageId = typeof req.body?.messageId === 'string' ? req.body.messageId : '';
    if (!messageId) {
      res.status(400).json({ ok: false, error: 'Geçerli bir messageId gerekli.' });
      return;
    }

    const pinned = hubState.pinMessage(messageId);
    if (!pinned) {
      res.status(404).json({ ok: false, error: 'Mesaj bulunamadı.' });
      return;
    }

    res.json({ ok: true, pinnedMessage: pinned });
  });

  app.post('/api/overlay/clear', (_req, res) => {
    hubState.clearPinnedMessage();
    res.json({ ok: true });
  });

  app.post('/api/overlay/queue/add', (req, res) => {
    const messageId = typeof req.body?.messageId === 'string' ? req.body.messageId : '';
    if (!messageId) {
      res.status(400).json({ ok: false, error: 'Geçerli bir messageId gerekli.' });
      return;
    }
    const queue = hubState.enqueueMessage(messageId);
    if (!queue) {
      res.status(404).json({ ok: false, error: 'Mesaj bulunamadı.' });
      return;
    }
    res.json({ ok: true, pinnedQueue: queue });
  });

  app.post('/api/overlay/queue/remove', (req, res) => {
    const messageId = typeof req.body?.messageId === 'string' ? req.body.messageId : '';
    const queue = hubState.removeFromQueue(messageId);
    res.json({ ok: true, pinnedQueue: queue });
  });

  app.post('/api/overlay/queue/clear', (_req, res) => {
    hubState.clearQueue();
    res.json({ ok: true, pinnedQueue: [] });
  });

  const handleQueueNext = (_req: express.Request, res: express.Response) => {
    const next = hubState.nextQueuedMessage();
    res.json({ ok: true, pinnedMessage: next, pinnedQueue: hubState.getSnapshot().pinnedQueue });
  };

  app.post('/api/overlay/queue/next', handleQueueNext);
  app.get('/api/overlay/queue/next', handleQueueNext);

  app.post('/api/overlay/settings', (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const validPositions: OverlayPosition[] = ['bottom-left', 'bottom-center', 'top-left'];
    const validSizes: OverlayFontSize[] = ['xs', 'sm', 'md', 'lg'];
    const validThemes: OverlayTheme[] = ['studio-dark', 'kick-emerald', 'clean-light'];
    const validFonts: OverlayFontFamily[] = ['plus-jakarta', 'inter', 'jetbrains-mono', 'system'];

    const patch: Record<string, unknown> = {};
    if (typeof body.position === 'string' && validPositions.includes(body.position as OverlayPosition)) {
      patch.position = body.position;
    }
    if (typeof body.fontSize === 'string' && validSizes.includes(body.fontSize as OverlayFontSize)) {
      patch.fontSize = body.fontSize;
    }
    if (typeof body.theme === 'string' && validThemes.includes(body.theme as OverlayTheme)) {
      patch.theme = body.theme;
    }
    if (typeof body.showPlatform === 'boolean') {
      patch.showPlatform = body.showPlatform;
    }
    if (typeof body.showBadges === 'boolean') {
      patch.showBadges = body.showBadges;
    }
    if (typeof body.autoHideSeconds === 'number' && Number.isFinite(body.autoHideSeconds)) {
      patch.autoHideSeconds = Math.max(0, Math.min(120, Math.round(body.autoHideSeconds)));
    }
    if (typeof body.bgOpacity === 'number' && Number.isFinite(body.bgOpacity)) {
      patch.bgOpacity = Math.max(0, Math.min(100, Math.round(body.bgOpacity)));
    }
    if (typeof body.accentColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(body.accentColor)) {
      patch.accentColor = body.accentColor;
    }
    if (typeof body.fontFamily === 'string' && validFonts.includes(body.fontFamily as OverlayFontFamily)) {
      patch.fontFamily = body.fontFamily;
    }
    if (typeof body.maxWidth === 'number' && Number.isFinite(body.maxWidth)) {
      patch.maxWidth = Math.max(260, Math.min(800, Math.round(body.maxWidth)));
    }

    const updated = hubState.updateOverlaySettings(patch);
    res.json({ ok: true, overlaySettings: updated });
  });

  app.post('/api/chat-overlay/settings', (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const validSizes: OverlayFontSize[] = ['xs', 'sm', 'md', 'lg'];
    const validThemes: ChatOverlayTheme[] = ['transparent-shadow', 'dark-glass', 'kick-emerald'];
    const validAligns: ChatOverlayAlign[] = ['left', 'right'];
    const validAnimations: ChatOverlayAnimation[] = ['slide-up', 'slide-side', 'fade', 'none'];
    const validFonts: OverlayFontFamily[] = ['plus-jakarta', 'inter', 'jetbrains-mono', 'system'];

    const patch: Record<string, unknown> = {};
    if (typeof body.maxMessages === 'number' && Number.isFinite(body.maxMessages)) {
      patch.maxMessages = Math.max(3, Math.min(60, Math.round(body.maxMessages)));
    }
    if (typeof body.fontSize === 'string' && validSizes.includes(body.fontSize as OverlayFontSize)) {
      patch.fontSize = body.fontSize;
    }
    if (typeof body.theme === 'string' && validThemes.includes(body.theme as ChatOverlayTheme)) {
      patch.theme = body.theme;
    }
    if (typeof body.align === 'string' && validAligns.includes(body.align as ChatOverlayAlign)) {
      patch.align = body.align;
    }
    if (typeof body.showPlatform === 'boolean') {
      patch.showPlatform = body.showPlatform;
    }
    if (typeof body.showBadges === 'boolean') {
      patch.showBadges = body.showBadges;
    }
    if (typeof body.hideAfterSeconds === 'number' && Number.isFinite(body.hideAfterSeconds)) {
      patch.hideAfterSeconds = Math.max(0, Math.min(120, Math.round(body.hideAfterSeconds)));
    }
    if (typeof body.bgOpacity === 'number' && Number.isFinite(body.bgOpacity)) {
      patch.bgOpacity = Math.max(0, Math.min(100, Math.round(body.bgOpacity)));
    }
    if (typeof body.maxWidth === 'number' && Number.isFinite(body.maxWidth)) {
      patch.maxWidth = Math.max(260, Math.min(800, Math.round(body.maxWidth)));
    }
    if (
      typeof body.animation === 'string' &&
      validAnimations.includes(body.animation as ChatOverlayAnimation)
    ) {
      patch.animation = body.animation;
    }
    if (typeof body.accentColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(body.accentColor)) {
      patch.accentColor = body.accentColor;
    }
    if (typeof body.fontFamily === 'string' && validFonts.includes(body.fontFamily as OverlayFontFamily)) {
      patch.fontFamily = body.fontFamily;
    }

    const updated = hubState.updateChatOverlaySettings(patch);
    res.json({ ok: true, chatOverlaySettings: updated });
  });

  app.post('/api/stats-overlay/settings', (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const validPositions: StatsOverlayPosition[] = [
      'top-right',
      'top-left',
      'bottom-right',
      'bottom-left',
    ];
    const validThemes: StatsOverlayTheme[] = [
      'studio-dark',
      'kick-emerald',
      'transparent-shadow',
    ];
    const validFonts: OverlayFontFamily[] = ['plus-jakarta', 'inter', 'jetbrains-mono', 'system'];

    const patch: Record<string, unknown> = {};
    if (
      typeof body.position === 'string' &&
      validPositions.includes(body.position as StatsOverlayPosition)
    ) {
      patch.position = body.position;
    }
    if (
      typeof body.theme === 'string' &&
      validThemes.includes(body.theme as StatsOverlayTheme)
    ) {
      patch.theme = body.theme;
    }
    if (typeof body.showViewers === 'boolean') {
      patch.showViewers = body.showViewers;
    }
    if (typeof body.showLikes === 'boolean') {
      patch.showLikes = body.showLikes;
    }
    if (typeof body.showPlatformBreakdown === 'boolean') {
      patch.showPlatformBreakdown = body.showPlatformBreakdown;
    }
    if (typeof body.bgOpacity === 'number' && Number.isFinite(body.bgOpacity)) {
      patch.bgOpacity = Math.max(0, Math.min(100, Math.round(body.bgOpacity)));
    }
    if (typeof body.accentColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(body.accentColor)) {
      patch.accentColor = body.accentColor;
    }
    if (typeof body.fontFamily === 'string' && validFonts.includes(body.fontFamily as OverlayFontFamily)) {
      patch.fontFamily = body.fontFamily;
    }

    const updated = hubState.updateStatsOverlaySettings(patch);
    res.json({ ok: true, statsOverlaySettings: updated });
  });

  app.post('/api/chat-filter/settings', (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const patch: Record<string, unknown> = {};
    if (typeof body.hideCommands === 'boolean') {
      patch.hideCommands = body.hideCommands;
    }
    if (typeof body.hideBots === 'boolean') {
      patch.hideBots = body.hideBots;
    }
    if (typeof body.applyFilterToDashboard === 'boolean') {
      patch.applyFilterToDashboard = body.applyFilterToDashboard;
    }
    if (typeof body.highlightQuestions === 'boolean') {
      patch.highlightQuestions = body.highlightQuestions;
    }

    const updated = hubState.updateChatFilterSettings(patch);
    res.json({ ok: true, chatFilterSettings: updated });
  });

  app.post('/api/sound/settings', (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const patch: Record<string, unknown> = {};
    if (typeof body.enabled === 'boolean') {
      patch.enabled = body.enabled;
    }
    if (typeof body.volume === 'number' && Number.isFinite(body.volume)) {
      patch.volume = Math.max(0, Math.min(100, Math.round(body.volume)));
    }

    const updated = hubState.updateSoundSettings(patch);
    res.json({ ok: true, soundSettings: updated });
  });

  app.post('/api/messages/clear', (_req, res) => {
    hubState.clearMessages();
    res.json({ ok: true });
  });

  app.post('/api/test-message', (req, res) => {
    const platform: Platform = req.body?.platform === 'youtube' ? 'youtube' : 'kick';
    const rawAuthor = typeof req.body?.author === 'string' ? req.body.author.trim().slice(0, 32) : '';
    const rawText = typeof req.body?.text === 'string' ? req.body.text.trim().slice(0, 280) : '';
    const validEvents: SupportEventType[] = ['sub', 'gift', 'superchat', 'membership'];
    const eventType =
      typeof req.body?.eventType === 'string' &&
      validEvents.includes(req.body.eventType as SupportEventType)
        ? (req.body.eventType as SupportEventType)
        : undefined;

    const author = rawAuthor || (platform === 'kick' ? 'Denemeİzleyici' : 'YouTubeİzleyici');
    const text =
      rawText ||
      (eventType === 'sub'
        ? '1 aylık abonelik başlattı'
        : platform === 'kick'
          ? 'Selam! StreamerChatHub OBS overlay testi sorunsuz çalışıyor.'
          : 'Selam! YouTube sohbet önizlemesi sorunsuz çalışıyor.');

    const id = `test-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const msg = {
      id,
      platform,
      author,
      authorColor: platform === 'kick' ? '#53FC18' : '#F87171',
      badges: [{ type: 'moderator', label: 'Mod' }],
      text,
      segments: [{ type: 'text' as const, value: text }],
      timestamp: Date.now(),
      highlightLabel: eventType === 'sub' ? 'Yeni Abonelik' : undefined,
      eventType,
    };

    hubState.addMessage(msg);
    if (req.body?.pin === true) {
      hubState.setPinnedMessage(msg);
    }

    res.json({ ok: true, message: msg });
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({ ok: false, error: 'API endpoint bulunamadı.' });
  });

  // --- Frontend Serving (lazy-load Vite only in dev to keep production RAM minimal) ---
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = fs.existsSync(path.resolve(__dirname, 'index.html'))
      ? __dirname
      : path.resolve(__dirname, 'dist');
    const indexPath = path.join(distDir, 'index.html');
    if (!fs.existsSync(indexPath)) {
      throw new Error(`Derlenmiş arayüz bulunamadı (${indexPath}). Önce "npm run build" çalıştırın.`);
    }
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(indexPath);
    });
  }

  server.on('error', (err: NodeJS.ErrnoException) => {
    if (err.code === 'EADDRINUSE') {
      console.error(
        `Port ${PORT} zaten kullanımda. Başka bir StreamerChatHub penceresi açıksa kapatın veya PORT ortam değişkenini değiştirin.`
      );
    } else {
      console.error('Sunucu hatası:', err.message);
    }
    process.exit(1);
  });

  server.listen(PORT, '0.0.0.0', () => {
    const localUrl = `http://localhost:${PORT}`;
    console.log(`StreamerChatHub listening on ${localUrl}`);
    if (shouldOpenBrowser) {
      openLocalBrowser(localUrl);
    }
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
