import { useCallback, useEffect, useState } from 'react';
import {
  createProduct,
  deleteProduct,
  fetchProducts,
  refreshProduct,
} from '../services/api-client';
import { initialProductsState, type ProductsState } from '../stores/products-store';

export function useProducts() {
  const [state, setState] = useState<ProductsState>(initialProductsState);

  const reload = useCallback(async () => {
    setState((prev) => ({ ...prev, isLoading: true, error: null }));
    try {
      const items = await fetchProducts();
      setState({ items, isLoading: false, error: null });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to reach PricePulse API';
      setState((prev) => ({ ...prev, isLoading: false, error: message }));
    }
  }, []);

  const addProduct = useCallback(async (url: string) => {
    const created = await createProduct(url);
    setState((prev) => ({
      ...prev,
      items: [created, ...prev.items],
      error: null,
    }));
  }, []);

  const triggerRefresh = useCallback(async (id: string) => {
    await refreshProduct(id);
  }, []);

  const removeProduct = useCallback(async (id: string) => {
    await deleteProduct(id);
    setState((prev) => ({
      ...prev,
      items: prev.items.filter((item) => item.id !== id),
    }));
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  return {
    ...state,
    reload,
    addProduct,
    triggerRefresh,
    removeProduct,
  };
}
