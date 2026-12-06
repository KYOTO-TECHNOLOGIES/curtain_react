import type { SurfaceFabric } from '../../../api/quotations';

export function fabricKey(fabric: SurfaceFabric, index: number): string {
  return fabric.client_id || (fabric.id ? `saved-${fabric.id}` : `fabric-${index}`);
}

export function fabricRows(fabrics: SurfaceFabric[] | undefined, legacyCode = ''): SurfaceFabric[] {
  return fabrics ?? [{ client_id: 'fabric-0', code: legacyCode, name: '', photo: null }];
}
