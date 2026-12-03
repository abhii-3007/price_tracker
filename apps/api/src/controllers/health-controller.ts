import type { Request, Response } from 'express';
import { checkMysqlHealth, type MysqlPool } from '../repositories/index.js';

export class HealthController {
  public constructor(private readonly pool: MysqlPool | null) {}

  public live = (_req: Request, res: Response): void => {
    res.status(200).json({
      status: 'ok',
      service: 'api',
      timestamp: new Date().toISOString(),
    });
  };

  public ready = async (_req: Request, res: Response): Promise<void> => {
    if (!this.pool) {
      res.status(503).json({
        status: 'unavailable',
        checks: { mysql: 'not_initialized' },
      });
      return;
    }

    await checkMysqlHealth(this.pool);
    res.status(200).json({
      status: 'ready',
      checks: { mysql: 'ok' },
      timestamp: new Date().toISOString(),
    });
  };
}
