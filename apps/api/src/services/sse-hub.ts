import type { Response } from 'express';
import type { AppLogger } from '@pricepulse/shared';

interface SseClient {
  id: string;
  res: Response;
}

export class SseHub {
  private readonly clients = new Map<string, SseClient>();
  private nextEventId = 1;
  private heartbeatTimer: NodeJS.Timeout | null = null;

  public constructor(private readonly logger: AppLogger) {}

  public start(heartbeatIntervalMs = 20_000): void {
    if (this.heartbeatTimer) return;
    this.heartbeatTimer = setInterval(() => {
      for (const client of this.clients.values()) {
        try {
          client.res.write(': heartbeat\n\n');
        } catch {
          this.clients.delete(client.id);
        }
      }
    }, heartbeatIntervalMs);
    this.heartbeatTimer.unref();
  }

  public addClient(id: string, res: Response): void {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    res.write('retry: 3000\n');
    res.write(
      `event: connected\ndata: ${JSON.stringify({ clientId: id, connectedAt: new Date().toISOString() })}\n\n`,
    );

    this.clients.set(id, { id, res });
    this.logger.debug({ clientId: id, totalClients: this.clients.size }, 'SSE client connected');

    res.on('close', () => {
      this.clients.delete(id);
      this.logger.debug(
        { clientId: id, totalClients: this.clients.size },
        'SSE client disconnected',
      );
    });
  }

  public broadcast(eventName: string, payload: unknown): void {
    if (this.clients.size === 0) return;

    const eventId = this.nextEventId++;
    const frame = `id: ${String(eventId)}\nevent: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;

    for (const [id, client] of this.clients.entries()) {
      try {
        client.res.write(frame);
      } catch {
        this.clients.delete(id);
      }
    }
  }

  public getClientCount(): number {
    return this.clients.size;
  }

  public closeAll(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    for (const client of this.clients.values()) {
      try {
        client.res.end();
      } catch {
        // Ignore already-closed stream
      }
    }
    this.clients.clear();
  }
}
