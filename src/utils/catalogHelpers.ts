export function getProductCategoryIds(product: {
  category_id: string;
  category_ids?: string[];
}): string[] {
  const raw = [
    product.category_id,
    ...(Array.isArray(product.category_ids) ? product.category_ids : []),
  ]
    .map((id) => (typeof id === 'string' ? id.trim() : ''))
    .filter(Boolean);
  return Array.from(new Set(raw)).slice(0, 10);
}

export function normalizeCategorySelection(
  primaryCategoryId: string,
  selectedCategoryIds?: string[],
): { category_id: string; category_ids: string[] } {
  const cleanList = Array.from(
    new Set(
      [
        ...(Array.isArray(selectedCategoryIds) ? selectedCategoryIds : []),
        primaryCategoryId,
      ]
        .map((id) => (typeof id === 'string' ? id.trim() : ''))
        .filter(Boolean),
    ),
  ).slice(0, 10);

  return {
    category_id: cleanList[0] || primaryCategoryId,
    category_ids: cleanList,
  };
}

export function isSafeStorefrontUrl(raw: string, maxLen = 300): boolean {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > maxLen) return false;
  if (trimmed.startsWith('/')) {
    return !trimmed.startsWith('//');
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function sanitizeStorefrontDestination(raw: string | undefined, fallback = '/shop'): string {
  if (!raw) return fallback;
  const trimmed = raw.trim();
  return isSafeStorefrontUrl(trimmed, 300) ? trimmed : fallback;
}

export function isExternalHttpUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.startsWith('/')) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}
