let nextDraftId = 0;

/** Temporary UI keys must also work on HTTP, where crypto.randomUUID is unavailable. */
export function createDraftId(prefix = 'draft'): string {
  nextDraftId += 1;
  return `${prefix}-${Date.now().toString(36)}-${nextDraftId.toString(36)}`;
}
