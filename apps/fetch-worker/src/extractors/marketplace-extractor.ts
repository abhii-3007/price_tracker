import * as cheerio from 'cheerio';
import type { ExtractedProduct } from '@pricepulse/contracts';
import { rupeesToPaise } from '@pricepulse/shared';
import { detectAccessBlock } from '../security/block-detector.js';

export function tryParseInrTextToPaise(rawText: string): number | null {
  const match = /₹?\s*([\d,]+(?:\.\d{1,2})?)/.exec(rawText);
  if (!match?.[1]) return null;
  try {
    return rupeesToPaise(match[1]);
  } catch {
    return null;
  }
}

export function parseAmazonProductHtml(html: string, httpStatus: number): ExtractedProduct {
  const block = detectAccessBlock(httpStatus, html);
  if (block.blocked && block.status) {
    return {
      title: null,
      imageUrl: null,
      pricePaise: null,
      mrpPaise: null,
      currency: 'INR',
      availability: 'unknown',
      status: block.status,
      statusReason: block.reason,
      extractionMethod: 'cheerio',
      httpStatus,
    };
  }

  const $ = cheerio.load(html);
  const title = $('#productTitle').text().trim() || null;
  const priceText =
    $('.a-price .a-offscreen').first().text().trim() ||
    $('#priceblock_ourprice').text().trim() ||
    $('#priceblock_dealprice').text().trim();
  const mrpText = $('.basisPrice .a-offscreen').first().text().trim();
  const availabilityText = $('#availability').text().trim().toLowerCase();
  const imageUrl = $('#landingImage').attr('src')?.trim() ?? null;

  const pricePaise = priceText ? tryParseInrTextToPaise(priceText) : null;
  const mrpPaise = mrpText ? tryParseInrTextToPaise(mrpText) : null;
  const availability = availabilityText.includes('unavailable')
    ? 'out_of_stock'
    : availabilityText.includes('in stock')
      ? 'in_stock'
      : 'unknown';

  return {
    title,
    imageUrl,
    pricePaise,
    mrpPaise,
    currency: 'INR',
    availability,
    status: pricePaise !== null ? 'live' : 'unavailable',
    statusReason: pricePaise !== null ? null : 'Price selector not found in static HTML',
    extractionMethod: 'cheerio',
    httpStatus,
  };
}

export function parseFlipkartProductHtml(html: string, httpStatus: number): ExtractedProduct {
  const block = detectAccessBlock(httpStatus, html);
  if (block.blocked && block.status) {
    return {
      title: null,
      imageUrl: null,
      pricePaise: null,
      mrpPaise: null,
      currency: 'INR',
      availability: 'unknown',
      status: block.status,
      statusReason: block.reason,
      extractionMethod: 'cheerio',
      httpStatus,
    };
  }

  const $ = cheerio.load(html);
  const title =
    $('span.VU-ZEz').first().text().trim() ||
    $('h1.yhB1nd').first().text().trim() ||
    $('title').text().trim() ||
    null;
  const priceText =
    $('div.Nx9bqj.CxhGGd').first().text().trim() || $('div._30jeq3._16Jk6d').first().text().trim();
  const mrpText =
    $('div.yRaY8j.A6\\+E6v').first().text().trim() ||
    $('div._3I9_wc._2p6lqe').first().text().trim();
  const bodyText = $('body').text().toLowerCase();

  const pricePaise = priceText ? tryParseInrTextToPaise(priceText) : null;
  const mrpPaise = mrpText ? tryParseInrTextToPaise(mrpText) : null;
  const availability =
    bodyText.includes('sold out') || bodyText.includes('currently out of stock')
      ? 'out_of_stock'
      : pricePaise !== null
        ? 'in_stock'
        : 'unknown';

  return {
    title,
    imageUrl: null,
    pricePaise,
    mrpPaise,
    currency: 'INR',
    availability,
    status: pricePaise !== null ? 'live' : 'unavailable',
    statusReason: pricePaise !== null ? null : 'Price selector not found in static HTML',
    extractionMethod: 'cheerio',
    httpStatus,
  };
}
