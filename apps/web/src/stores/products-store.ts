import type { ProductDto } from '../services/api-client';

export interface ProductsState {
  items: ProductDto[];
  isLoading: boolean;
  error: string | null;
}

export const initialProductsState: ProductsState = {
  items: [],
  isLoading: true,
  error: null,
};
