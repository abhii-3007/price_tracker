import { randomUUID } from 'node:crypto';
import type { Request, Response } from 'express';
import type { SseHub } from '../services/sse-hub.js';

export class EventsController {
  public constructor(private readonly sseHub: SseHub) {}

  public stream = (_req: Request, res: Response): void => {
    const clientId = randomUUID();
    this.sseHub.addClient(clientId, res);
  };
}
