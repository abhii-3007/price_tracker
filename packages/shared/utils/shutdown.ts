import type { AppLogger } from '../logger/logger.js';

export interface ShutdownOptions {
  logger: AppLogger;
  onShutdown: (signal: string) => Promise<void>;
  timeoutMs?: number | undefined;
}

/**
 * Registers SIGINT, SIGTERM, uncaughtException, and unhandledRejection handlers
 * so services drain HTTP servers, Kafka consumers, and MySQL pools cleanly.
 */
export function registerShutdownHandlers(options: ShutdownOptions): () => void {
  const timeoutMs = options.timeoutMs ?? 10_000;
  let isShuttingDown = false;

  const executeShutdown = async (signal: string, exitCode: number): Promise<void> => {
    if (isShuttingDown) return;
    isShuttingDown = true;
    options.logger.info({ signal }, 'Initiating graceful shutdown');

    const timer = setTimeout(() => {
      options.logger.error({ signal, timeoutMs }, 'Graceful shutdown timed out; forcing exit');
      process.exit(1);
    }, timeoutMs);
    timer.unref();

    try {
      await options.onShutdown(signal);
      clearTimeout(timer);
      options.logger.info({ signal }, 'Graceful shutdown completed');
      process.exit(exitCode);
    } catch (error) {
      clearTimeout(timer);
      options.logger.error({ err: error, signal }, 'Error during graceful shutdown');
      process.exit(1);
    }
  };

  const onSigInt = (): void => {
    void executeShutdown('SIGINT', 0);
  };
  const onSigTerm = (): void => {
    void executeShutdown('SIGTERM', 0);
  };
  const onUncaughtException = (error: Error): void => {
    options.logger.fatal({ err: error }, 'Uncaught exception');
    void executeShutdown('uncaughtException', 1);
  };
  const onUnhandledRejection = (reason: unknown): void => {
    options.logger.fatal({ err: reason }, 'Unhandled promise rejection');
    void executeShutdown('unhandledRejection', 1);
  };

  process.on('SIGINT', onSigInt);
  process.on('SIGTERM', onSigTerm);
  process.on('uncaughtException', onUncaughtException);
  process.on('unhandledRejection', onUnhandledRejection);

  return () => {
    process.off('SIGINT', onSigInt);
    process.off('SIGTERM', onSigTerm);
    process.off('uncaughtException', onUncaughtException);
    process.off('unhandledRejection', onUnhandledRejection);
  };
}
