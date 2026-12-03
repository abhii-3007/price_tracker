import type { Request, Response } from 'express';
import type { CreateProductBody } from '@pricepulse/contracts';
import type { ProductService } from '../services/product-service.js';

export class ProductController {
  public constructor(private readonly productService: ProductService) {}

  public list = async (_req: Request, res: Response): Promise<void> => {
    const products = await this.productService.listProducts();
    res.status(200).json({ data: products });
  };

  public create = async (_req: Request, res: Response): Promise<void> => {
    const body = res.locals['validatedBody'] as CreateProductBody;
    const requestId =
      typeof res.locals['requestId'] === 'string' ? res.locals['requestId'] : 'api-request';
    const product = await this.productService.createProduct(body, requestId);
    res.status(201).json({ data: product });
  };

  public getHistory = async (_req: Request, res: Response): Promise<void> => {
    const { id } = res.locals['validatedParams'] as { id: string };
    const { range } = res.locals['validatedQuery'] as { range: '24h' | '7d' | '30d' | 'all' };
    const result = await this.productService.getProductHistory(id, range);
    res.status(200).json({ data: result });
  };

  public remove = async (_req: Request, res: Response): Promise<void> => {
    const { id } = res.locals['validatedParams'] as { id: string };
    await this.productService.deleteProduct(id);
    res.status(204).send();
  };

  public refresh = async (_req: Request, res: Response): Promise<void> => {
    const { id } = res.locals['validatedParams'] as { id: string };
    const requestId =
      typeof res.locals['requestId'] === 'string' ? res.locals['requestId'] : 'api-refresh';
    const result = await this.productService.requestRefresh(id, requestId);
    res.status(202).json({ data: result });
  };
}
