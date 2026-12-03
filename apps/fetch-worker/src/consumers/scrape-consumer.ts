import {
  createEventEnvelope,
  priceCheckRequestedEventSchema,
  type ExtractedProduct,
  type PriceCheckRequestedPayload,
} from '@pricepulse/contracts';
import {
  createManagedConsumer,
  TOPICS,
  type EventProducer,
  type KafkaConfig,
  type ManagedConsumer,
} from '@pricepulse/kafka';
import type { AppLogger } from '@pricepulse/shared';
import { RobotsChecker } from '../compliance/robots-checker.js';
import type { FetchWorkerConfig } from '../config.js';
import {
  parseAmazonProductHtml,
  parseFlipkartProductHtml,
} from '../extractors/marketplace-extractor.js';
import { extractWithPlaywrightFallback } from '../extractors/playwright-extractor.js';
import { DomainRateLimiter } from '../providers/domain-rate-limiter.js';
import { validateOutboundTarget } from '../security/ssrf-guard.js';
import { verifyExtractedProduct } from '../verification/snapshot-verifier.js';

export function createFetchConsumer(
  config: FetchWorkerConfig & KafkaConfig,
  producer: EventProducer,
  logger: AppLogger,
): ManagedConsumer {
  const rateLimiter = new DomainRateLimiter({
    amazon_in: config.AMAZON_MIN_INTERVAL_MS,
    flipkart: config.FLIPKART_MIN_INTERVAL_MS,
  });
  const robotsChecker = new RobotsChecker(config.SCRAPE_USER_AGENT);

  const handleFetchRequest = async (
    payload: PriceCheckRequestedPayload,
    correlationId: string,
  ): Promise<void> => {
    const { canonicalUrl } = await validateOutboundTarget(payload.canonicalUrl);
    const allowedByRobots = await robotsChecker.isAllowed(canonicalUrl);

    let rawExtracted: ExtractedProduct;
    if (!allowedByRobots) {
      rawExtracted = {
        title: null,
        imageUrl: null,
        pricePaise: null,
        mrpPaise: null,
        currency: 'INR',
        availability: 'unknown',
        status: 'blocked',
        statusReason: 'Disallowed by marketplace robots.txt policy',
        extractionMethod: 'none',
        httpStatus: null,
      };
    } else {
      await rateLimiter.acquire(payload.marketplace);

      const response = await fetch(canonicalUrl, {
        method: 'GET',
        redirect: 'manual',
        signal: AbortSignal.timeout(config.SCRAPE_TIMEOUT_MS),
        headers: {
          'user-agent': config.SCRAPE_USER_AGENT,
          'accept-language': 'en-IN,en;q=0.9',
          accept: 'text/html,application/xhtml+xml',
        },
      });

      const html = await response.text();
      rawExtracted =
        payload.marketplace === 'amazon_in'
          ? parseAmazonProductHtml(html, response.status)
          : parseFlipkartProductHtml(html, response.status);

      if (rawExtracted.status === 'unavailable' && response.status === 200) {
        const playwrightResult = await extractWithPlaywrightFallback({
          canonicalUrl,
          marketplace: payload.marketplace,
          userAgent: config.SCRAPE_USER_AGENT,
          timeoutMs: config.SCRAPE_TIMEOUT_MS,
          logger,
        });
        if (playwrightResult) {
          rawExtracted = playwrightResult;
        }
      }
    }

    const verified = verifyExtractedProduct(rawExtracted);
    const fetchedEnvelope = createEventEnvelope(
      'price.fetched',
      {
        productId: payload.productId,
        marketplace: payload.marketplace,
        canonicalUrl,
        ...verified,
        capturedAt: new Date().toISOString(),
      },
      correlationId,
    );

    await producer.publish(
      TOPICS.PRICE_FETCHED,
      payload.productId,
      JSON.stringify(fetchedEnvelope),
    );
  };

  return createManagedConsumer({
    kafkaConfig: config,
    groupSuffix: 'fetch-worker',
    topics: [TOPICS.SCRAPE_REQUESTED],
    schema: priceCheckRequestedEventSchema,
    logger,
    dlqProducer: producer,
    onMessage: async (event) => {
      await handleFetchRequest(event.payload, event.correlationId);
    },
  });
}
