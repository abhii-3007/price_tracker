import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { AppError, isOperationalError, type AppLogger } from '@pricepulse/shared';

export function createErrorHandlerMiddleware(baseLogger: AppLogger, nodeEnv: string) {
  return (err: unknown, req: Request, res: Response, _next: NextFunction): void => {
    const requestId =
      typeof res.locals['requestId'] === 'string' ? res.locals['requestId'] : undefined;
    const reqLogger = (res.locals['logger'] as AppLogger | undefined) ?? baseLogger;

    if (err instanceof ZodError) {
      res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Request validation failed',
          details: {
            issues: err.issues.map((issue) => ({
              path: issue.path.join('.') || '(root)',
              message: issue.message,
            })),
          },
          requestId,
        },
      });
      return;
    }

    if (err instanceof AppError) {
      if (!isOperationalError(err)) {
        reqLogger.error({ err, path: req.originalUrl }, 'Non-operational application error');
      } else {
        reqLogger.warn(
          { code: err.code, message: err.message, path: req.originalUrl },
          'Operational error',
        );
      }

      res.status(err.statusCode).json({
        error: {
          code: err.code,
          message: err.message,
          ...(nodeEnv !== 'production' && err.details ? { details: err.details } : {}),
          requestId,
        },
      });
      return;
    }

    reqLogger.error({ err, path: req.originalUrl }, 'Unhandled error in HTTP request');
    res.status(500).json({
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'An unexpected error occurred',
        requestId,
      },
    });
  };
}
