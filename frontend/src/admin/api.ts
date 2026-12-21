import { requestApi } from '../api/client';
import type { CatalogResource } from './catalogs';

export interface CatalogItem {
  id: number;
  [field: string]: string | number;
}

export type CatalogInput = Record<string, string | number>;

export async function getCatalog(resource: CatalogResource): Promise<CatalogItem[]> {
  const response = await requestApi(`/admin/${resource}`);
  const data: { items: CatalogItem[] } = await response.json();
  return data.items;
}

export async function saveCatalogItem(resource: CatalogResource, id: number | null, data: CatalogInput) {
  const response = await requestApi(`/admin/${resource}${id === null ? '' : `/${id}`}`, {
    method: id === null ? 'POST' : 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  const result: { item: CatalogItem } = await response.json();
  return result.item;
}

export async function deleteCatalogItem(resource: CatalogResource, id: number) {
  await requestApi(`/admin/${resource}/${id}`, { method: 'DELETE' });
}
