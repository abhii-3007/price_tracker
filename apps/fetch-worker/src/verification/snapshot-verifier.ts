import { extractedProductSchema, type ExtractedProduct } from '@pricepulse/contracts';

export function verifyExtractedProduct(candidate: unknown): ExtractedProduct {
  return extractedProductSchema.parse(candidate);
}
