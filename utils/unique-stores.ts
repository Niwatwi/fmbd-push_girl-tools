type StoreWithCode = {
  store_code?: unknown;
};

export function deduplicateStoresByCode<T extends StoreWithCode>(
  stores: T[],
): T[] {
  const seen = new Set<string>();
  return stores.filter((store) => {
    const code = String(store.store_code ?? "")
      .trim()
      .toUpperCase();
    if (!code) return true;
    if (seen.has(code)) return false;
    seen.add(code);
    return true;
  });
}
