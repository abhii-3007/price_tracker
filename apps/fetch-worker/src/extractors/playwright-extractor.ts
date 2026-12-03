import { chromium } from 'playwright';
import type { ExtractedProduct, Marketplace } from '@pricepulse/contracts';
import type { AppLogger } from '@pricepulse/shared';
import { parseAmazonProductHtml, parseFlipkartProductHtml } from './marketplace-extractor.js';

export async function extractWithPlaywrightFallback(options: {
  canonicalUrl: string;
  marketplace: Marketplace;
  userAgent: string;
  timeoutMs: number;
  logger: AppLogger;
}): Promise<ExtractedProduct | null> {
  let browser: Awaited<ReturnType<typeof chromium.launch>> | null = null;

  try {
    browser = await chromium.launch({
      headless: true,
      args: ['--no-sandbox', '--disable-dev-shm-usage'],
    });

    const context = await browser.newContext({
      userAgent: options.userAgent,
      locale: 'en-IN',
    });

    try {
      const page = await context.newPage();
      await page.route('**/*', (route) => {
        const type = route.request().resourceType();
        if (type === 'image' || type === 'media' || type === 'font') {
          return route.abort();
        }
        return route.continue();
      });

      const response = await page.goto(options.canonicalUrl, {
        waitUntil: 'domcontentloaded',
        timeout: options.timeoutMs,
      });
      const httpStatus = response?.status() ?? 200;
      const html = await page.content();

      const parsed =
        options.marketplace === 'amazon_in'
          ? parseAmazonProductHtml(html, httpStatus)
          : parseFlipkartProductHtml(html, httpStatus);

      return {
        ...parsed,
        extractionMethod: 'playwright',
      };
    } finally {
      await context.close();
    }
  } catch (error) {
    options.logger.warn(
      { err: error, url: options.canonicalUrl },
      'Playwright fallback unavailable or timed out; retaining static HTML result',
    );
    return null;
  } finally {
    if (browser) {
      await browser.close();
    }
  }
}
