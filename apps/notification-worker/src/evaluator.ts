import type { AlertRecord, PriceUpdatedPayload } from '@pricepulse/contracts';
import { calculateDropBps } from '@pricepulse/shared';

export function shouldTriggerAlert(
  alert: AlertRecord,
  event: PriceUpdatedPayload,
  now = new Date(),
): boolean {
  if (!alert.isActive || event.status !== 'live') {
    return false;
  }

  if (alert.lastTriggeredAt) {
    const cooldownMs = alert.cooldownMinutes * 60 * 1_000;
    if (now.getTime() - alert.lastTriggeredAt.getTime() < cooldownMs) {
      return false;
    }
  }

  switch (alert.ruleType) {
    case 'below_price': {
      if (event.currentPricePaise === null || alert.targetPricePaise === null) return false;
      return event.currentPricePaise <= alert.targetPricePaise;
    }
    case 'percent_drop': {
      if (
        event.previousPricePaise === null ||
        event.currentPricePaise === null ||
        alert.dropBps === null
      ) {
        return false;
      }
      const dropBps = calculateDropBps(event.previousPricePaise, event.currentPricePaise);
      return dropBps >= alert.dropBps;
    }
    case 'back_in_stock': {
      return event.previousAvailability === 'out_of_stock' && event.availability === 'in_stock';
    }
  }
}
