import type { NextFunction, Request, Response } from 'express';
import { safeCompareTokens, UnauthorizedError } from '@pricepulse/shared';

export function createAdminAuthMiddleware(adminToken: string | undefined) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!adminToken) {
      next();
      return;
    }

    const authHeader = req.header('authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedError('Missing Bearer token');
    }

    const providedToken = authHeader.slice('Bearer '.length).trim();
    if (!safeCompareTokens(providedToken, adminToken)) {
      throw new UnauthorizedError('Invalid Bearer token');
    }

    next();
  };
}
