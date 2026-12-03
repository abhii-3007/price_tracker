import { randomUUID } from 'node:crypto';
import {
  createEventEnvelope,
  type CreateProductBody,
  type PriceSnapshotRecord,
  type ProductRecord,
} from '@pricepulse/contracts';
import { TOPICS } from '@pricepulse/kafka';
import { canonicalizeMarketplaceUrl, ConflictError, NotFoundError } from '@pricepulse/shared';
import {
  OutboxRepository,
  ProductRepository,
  withTransaction,
  type MysqlPool,
} from '../repositories/index.js';

export class ProductService {
  public constructor(
    private readonly pool: MysqlPool,
    private readonly defaultCheckIntervalSeconds: number,
    private readonly productRepo = new ProductRepository(),
    private readonly outboxRepo = new OutboxRepository(),
  ) {}

  public async listProducts(): Promise<ProductRecord[]> {
    return this.productRepo.listAll(this.pool);
  }

  public async getProductById(id: string): Promise<ProductRecord> {
    const product = await this.productRepo.findById(this.pool, id);
    if (!product) {
      throw new NotFoundError('Product not found', { productId: id });
    }
    return product;
  }

  public async createProduct(
    input: CreateProductBody,
    correlationId: string,
  ): Promise<ProductRecord> {
    const canonical = canonicalizeMarketplaceUrl(input.url);
    const productId = randomUUID();
    const checkIntervalSeconds = input.checkIntervalSeconds ?? this.defaultCheckIntervalSeconds;

    const eventEnvelope = createEventEnvelope(
      'price.check.requested',
      {
        productId,
        marketplace: canonical.marketplace,
        externalId: canonical.externalId,
        canonicalUrl: canonical.canonicalUrl,
        reason: 'initial_track' as const,
      },
      correlationId,
    );

    try {
      await withTransaction(this.pool, async (conn) => {
        await this.productRepo.insert(conn, {
          id: productId,
          marketplace: canonical.marketplace,
          externalId: canonical.externalId,
          canonicalUrl: canonical.canonicalUrl,
          title: `${canonical.marketplace === 'amazon_in' ? 'Amazon India' : 'Flipkart'} (${canonical.externalId})`,
          checkIntervalSeconds,
        });

        await this.outboxRepo.insert(conn, {
          id: eventEnvelope.eventId,
          topic: TOPICS.SCRAPE_REQUESTED,
          partitionKey: productId,
          eventType: eventEnvelope.eventType,
          payloadJson: JSON.stringify(eventEnvelope),
        });
      });
    } catch (error) {
      const mysqlError = error as { code?: string };
      if (mysqlError.code === 'ER_DUP_ENTRY') {
        throw new ConflictError('Product is already being tracked', {
          marketplace: canonical.marketplace,
          externalId: canonical.externalId,
        });
      }
      throw error;
    }

    return this.getProductById(productId);
  }

  public async deleteProduct(id: string): Promise<void> {
    const deleted = await this.productRepo.deleteById(this.pool, id);
    if (!deleted) {
      throw new NotFoundError('Product not found', { productId: id });
    }
  }

  public async getProductHistory(
    id: string,
    range: '24h' | '7d' | '30d' | 'all',
  ): Promise<{ product: ProductRecord; snapshots: PriceSnapshotRecord[] }> {
    const product = await this.getProductById(id);
    const now = Date.now();
    const rangeMs: Record<typeof range, number | null> = {
      '24h': 24 * 60 * 60 * 1000,
      '7d': 7 * 24 * 60 * 60 * 1000,
      '30d': 30 * 24 * 60 * 60 * 1000,
      all: null,
    };

    const windowMs = rangeMs[range];
    const sinceDate = windowMs !== null ? new Date(now - windowMs) : null;
    const snapshots = await this.productRepo.listSnapshots(this.pool, id, sinceDate);
    return { product, snapshots };
  }

  public async requestRefresh(id: string, correlationId: string): Promise<{ queued: true }> {
    const product = await this.getProductById(id);
    const eventEnvelope = createEventEnvelope(
      'price.check.requested',
      {
        productId: product.id,
        marketplace: product.marketplace,
        externalId: product.externalId,
        canonicalUrl: product.canonicalUrl,
        reason: 'manual_refresh' as const,
      },
      correlationId,
    );

    await this.outboxRepo.insert(this.pool, {
      id: eventEnvelope.eventId,
      topic: TOPICS.SCRAPE_REQUESTED,
      partitionKey: product.id,
      eventType: eventEnvelope.eventType,
      payloadJson: JSON.stringify(eventEnvelope),
    });

    return { queued: true };
  }
}
