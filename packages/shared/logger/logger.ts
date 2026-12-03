import pino, { type Logger, type LoggerOptions } from 'pino';

export type AppLogger = Logger;

export interface CreateLoggerOptions {
  service: string;
  level?: string | undefined;
  pretty?: boolean | undefined;
  nodeEnv?: string | undefined;
}

const REDACTED_PATHS = [
  'password',
  'pass',
  'secret',
  'token',
  'apiKey',
  'authorization',
  'cookie',
  'smtpPass',
  'telegramBotToken',
  'destination',
  'email',
  '*.password',
  '*.pass',
  '*.secret',
  '*.token',
  '*.apiKey',
  '*.authorization',
  '*.cookie',
  '*.smtpPass',
  '*.telegramBotToken',
  'req.headers.authorization',
  'req.headers.cookie',
  'req.headers["x-api-key"]',
  'headers.authorization',
  'headers.cookie',
];

/**
 * Creates a structured Pino JSON logger with automatic secret & PII redaction.
 */
export function createLogger(options: CreateLoggerOptions): AppLogger {
  const isPretty =
    Boolean(options.pretty) && options.nodeEnv !== 'production' && options.nodeEnv !== 'test';

  const pinoOptions: LoggerOptions = {
    name: options.service,
    level: options.level ?? 'info',
    base: { service: options.service },
    timestamp: pino.stdTimeFunctions.isoTime,
    redact: {
      paths: REDACTED_PATHS,
      censor: '[REDACTED]',
    },
    serializers: {
      err: pino.stdSerializers.err,
    },
  };

  if (isPretty) {
    pinoOptions.transport = {
      target: 'pino-pretty',
      options: {
        colorize: true,
        translateTime: 'SYS:standard',
        ignore: 'pid,hostname',
      },
    };
  }

  return pino(pinoOptions);
}

export function withCorrelation(
  logger: AppLogger,
  context: {
    correlationId?: string | undefined;
    requestId?: string | undefined;
    eventId?: string | undefined;
    productId?: string | undefined;
  },
): AppLogger {
  const bindings: Record<string, string> = {};
  if (context.correlationId) bindings['correlationId'] = context.correlationId;
  if (context.requestId) bindings['requestId'] = context.requestId;
  if (context.eventId) bindings['eventId'] = context.eventId;
  if (context.productId) bindings['productId'] = context.productId;
  return logger.child(bindings);
}
