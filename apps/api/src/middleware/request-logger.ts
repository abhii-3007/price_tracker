import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { withCorrelation, type AppLogger } from '@pricepulse/shared';

export interface RequestContextLocals {
  requestId: string;
  logger: AppLogger;
}

export function createRequestLoggerMiddleware(baseLogger: AppLogger) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const incomingId = req.header('x-request-id');
    const requestId = incomingId && incomingId.trim().length > 0 ? incomingId.trim() : randomUUID();
    const startTime = process.hrtime.bigint();
    const reqLogger = withCorrelation(baseLogger, { requestId, correlationId: requestId });

    res.setHeader('x-request-id', requestId);
    res.locals['requestId'] = requestId;
    res.locals['logger'] = reqLogger;

    res.on('finish', () => {
      const durationMs = Number(process.hrtime.bigint() - startTime) / 1_000_000;
      reqLogger.info(
        {
          method: req.method,
          path: req.originalUrl,
          statusCode: res.statusCode,
          durationMs: Math.round(durationMs * 100) / 100,
        },
        'HTTP request completed',
      );
    });

    next();
  };
}
