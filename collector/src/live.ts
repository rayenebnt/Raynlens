import * as signalR from '@microsoft/signalr';
import { config } from './config.ts';
import type { RawBid } from './types.ts';

export interface Live {
  stop(): Promise<void>;
  /** Connected, Connecting, Reconnecting or Disconnected. */
  state(): string;
  /** When the last bid arrived, or null. */
  lastBidAt(): Date | null;
}

const RETRY_MS = [0, 2_000, 5_000, 10_000, 30_000, 60_000];

/**
 * Follows the public live channel of the vehicles auction: the site pushes each new bid there,
 * with the lot's new price, its number of bids and its end (which moves when a late bid extends it).
 * Reconnects by itself, forever, until stopped.
 */
export function startLive(onBid: (msg: RawBid) => void, log: (msg: string) => void): Live {
  let stopped = false;
  let last: Date | null = null;
  let restartTimer: NodeJS.Timeout | null = null;

  const hub = new signalR.HubConnectionBuilder()
    .withUrl(config.bidsHub, {
      skipNegotiation: true,
      transport: signalR.HttpTransportType.WebSockets,
      headers: { 'User-Agent': config.userAgent },
    })
    .withServerTimeout(60_000)
    .withKeepAliveInterval(15_000)
    .withAutomaticReconnect({
      nextRetryDelayInMilliseconds: (ctx) => (RETRY_MS[Math.min(ctx.previousRetryCount, RETRY_MS.length - 1)] ?? 60_000) + Math.floor(Math.random() * 1000),
    })
    .configureLogging(signalR.LogLevel.None)
    .build();

  const join = () =>
    hub.invoke('JoinChannel', config.vehicles).then(
      () => log(`live: listening to the vehicles channel`),
      (err: Error) => log(`live: could not join the channel (${err.message})`),
    );

  hub.on('HeartBeat', () => {
    hub.send('Pong').catch(() => undefined);
  });
  hub.on('SendPublicBid', (msg: RawBid) => {
    last = new Date();
    try {
      if (msg && msg.auctionType === config.vehicles) onBid(msg);
    } catch (err) {
      log(`live: a bid could not be saved (${(err as Error).message})`);
    }
    if (msg && msg.messageId !== null && msg.messageId !== undefined) hub.invoke('AcknowledgeMessage', msg.messageId).catch(() => undefined);
  });
  hub.onreconnecting(() => log('live: connection lost, reconnecting'));
  hub.onreconnected(() => {
    log('live: reconnected');
    void join();
  });
  hub.onclose(() => {
    if (!stopped) schedule(30_000);
  });

  function schedule(ms: number) {
    if (restartTimer || stopped) return;
    restartTimer = setTimeout(() => {
      restartTimer = null;
      void start();
    }, ms);
  }

  async function start() {
    try {
      await hub.start();
      await join();
    } catch (err) {
      log(`live: could not connect (${(err as Error).message}); new try in 30 s`);
      schedule(30_000);
    }
  }

  void start();

  return {
    async stop() {
      stopped = true;
      if (restartTimer) clearTimeout(restartTimer);
      await hub.stop().catch(() => undefined);
    },
    state: () => hub.state,
    lastBidAt: () => last,
  };
}
