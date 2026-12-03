import type { NextFunction, Request, Response } from 'express';
import type { z } from 'zod';

export function validateBody<TSchema extends z.ZodTypeAny>(schema: TSchema) {
  return (req: Request, res: Response, next: NextFunction): void => {
    res.locals['validatedBody'] = schema.parse(req.body);
    next();
  };
}

export function validateParams<TSchema extends z.ZodTypeAny>(schema: TSchema) {
  return (req: Request, res: Response, next: NextFunction): void => {
    res.locals['validatedParams'] = schema.parse(req.params);
    next();
  };
}

export function validateQuery<TSchema extends z.ZodTypeAny>(schema: TSchema) {
  return (req: Request, res: Response, next: NextFunction): void => {
    res.locals['validatedQuery'] = schema.parse(req.query);
    next();
  };
}
