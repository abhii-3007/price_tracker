import { useEffect, useState } from 'react';
import { getApiBaseUrl } from '../services/api-client';

export type StreamConnectionStatus = 'connecting' | 'live' | 'reconnecting';

export interface StreamEventNotice {
  type: 'price.updated' | 'alert.triggered';
  productId: string;
  title: string;
  receivedAt: string;
}

export function usePriceStream(onPriceUpdate: () => void, onAlertTriggered: () => void) {
  const [status, setStatus] = useState<StreamConnectionStatus>('connecting');
  const [lastNotice, setLastNotice] = useState<StreamEventNotice | null>(null);

  useEffect(() => {
    const source = new EventSource(`${getApiBaseUrl()}/api/v1/events/stream`);

    source.addEventListener('connected', () => {
      setStatus('live');
    });

    source.addEventListener('price.updated', (event: MessageEvent<string>) => {
      setStatus('live');
      try {
        const parsed = JSON.parse(event.data) as { productId?: string; title?: string };
        if (parsed.productId && parsed.title) {
          setLastNotice({
            type: 'price.updated',
            productId: parsed.productId,
            title: parsed.title,
            receivedAt: new Date().toISOString(),
          });
        }
      } catch {
        // Ignore malformed SSE payload
      }
      onPriceUpdate();
    });

    source.addEventListener('alert.triggered', (event: MessageEvent<string>) => {
      setStatus('live');
      try {
        const parsed = JSON.parse(event.data) as { productId?: string; title?: string };
        if (parsed.productId && parsed.title) {
          setLastNotice({
            type: 'alert.triggered',
            productId: parsed.productId,
            title: parsed.title,
            receivedAt: new Date().toISOString(),
          });
        }
      } catch {
        // Ignore malformed SSE payload
      }
      onAlertTriggered();
    });

    source.onerror = () => {
      setStatus('reconnecting');
    };

    return () => {
      source.close();
    };
  }, [onPriceUpdate, onAlertTriggered]);

  return { status, lastNotice };
}
