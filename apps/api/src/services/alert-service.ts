import { randomUUID } from 'node:crypto';
import type { AlertRecord, CreateAlertBody, UpdateAlertBody } from '@pricepulse/contracts';
import { NotFoundError } from '@pricepulse/shared';
import {
  AlertRepository,
  DeliveryRepository,
  ProductRepository,
  type DeliveryWithContext,
  type MysqlPool,
} from '../repositories/index.js';

export class AlertService {
  public constructor(
    private readonly pool: MysqlPool,
    private readonly alertRepo = new AlertRepository(),
    private readonly productRepo = new ProductRepository(),
    private readonly deliveryRepo = new DeliveryRepository(),
  ) {}

  public async listAlerts(productId?: string): Promise<AlertRecord[]> {
    return this.alertRepo.listAll(this.pool, productId);
  }

  public async createAlert(input: CreateAlertBody): Promise<AlertRecord> {
    const product = await this.productRepo.findById(this.pool, input.productId);
    if (!product) {
      throw new NotFoundError('Product not found for alert', { productId: input.productId });
    }

    const alertId = randomUUID();
    await this.alertRepo.insert(this.pool, {
      id: alertId,
      productId: input.productId,
      ruleType: input.ruleType,
      targetPricePaise: input.targetPricePaise ?? null,
      dropBps: input.dropBps ?? null,
      channel: input.channel,
      destination: input.destination,
      cooldownMinutes: input.cooldownMinutes,
    });

    const created = await this.alertRepo.findById(this.pool, alertId);
    if (!created) {
      throw new NotFoundError('Created alert could not be reloaded');
    }
    return created;
  }

  public async updateAlert(id: string, patch: UpdateAlertBody): Promise<AlertRecord> {
    const updated = await this.alertRepo.updateById(this.pool, id, {
      isActive: patch.isActive,
      targetPricePaise: patch.targetPricePaise,
      dropBps: patch.dropBps,
      cooldownMinutes: patch.cooldownMinutes,
    });
    if (!updated) {
      throw new NotFoundError('Alert not found', { alertId: id });
    }
    const alert = await this.alertRepo.findById(this.pool, id);
    if (!alert) {
      throw new NotFoundError('Alert not found', { alertId: id });
    }
    return alert;
  }

  public async deleteAlert(id: string): Promise<void> {
    const deleted = await this.alertRepo.deleteById(this.pool, id);
    if (!deleted) {
      throw new NotFoundError('Alert not found', { alertId: id });
    }
  }

  public async listRecentDeliveries(limit: number): Promise<DeliveryWithContext[]> {
    return this.deliveryRepo.listRecent(this.pool, limit);
  }
}
