import type { Request, Response } from 'express';
import type { CreateAlertBody, TestNotificationBody, UpdateAlertBody } from '@pricepulse/contracts';
import type { AlertService } from '../services/alert-service.js';
import type { NotificationTestService } from '../services/notification-test-service.js';

export class AlertController {
  public constructor(
    private readonly alertService: AlertService,
    private readonly notificationTestService: NotificationTestService,
  ) {}

  public list = async (_req: Request, res: Response): Promise<void> => {
    const query = res.locals['validatedQuery'] as { productId?: string | undefined };
    const alerts = await this.alertService.listAlerts(query.productId);
    res.status(200).json({ data: alerts });
  };

  public create = async (_req: Request, res: Response): Promise<void> => {
    const body = res.locals['validatedBody'] as CreateAlertBody;
    const alert = await this.alertService.createAlert(body);
    res.status(201).json({ data: alert });
  };

  public update = async (_req: Request, res: Response): Promise<void> => {
    const { id } = res.locals['validatedParams'] as { id: string };
    const body = res.locals['validatedBody'] as UpdateAlertBody;
    const alert = await this.alertService.updateAlert(id, body);
    res.status(200).json({ data: alert });
  };

  public remove = async (_req: Request, res: Response): Promise<void> => {
    const { id } = res.locals['validatedParams'] as { id: string };
    await this.alertService.deleteAlert(id);
    res.status(204).send();
  };

  public listDeliveries = async (_req: Request, res: Response): Promise<void> => {
    const { limit } = res.locals['validatedQuery'] as { limit: number };
    const deliveries = await this.alertService.listRecentDeliveries(limit);
    res.status(200).json({ data: deliveries });
  };

  public testNotification = async (_req: Request, res: Response): Promise<void> => {
    const body = res.locals['validatedBody'] as TestNotificationBody;
    const result = await this.notificationTestService.sendTest(body);
    res.status(200).json({ data: result });
  };
}
