type PromotionRuleTarget = {
  target_type?: unknown;
  target_value?: unknown;
};

type StoreRuleContext = {
  account?: unknown;
  company_tag?: unknown;
  store_code?: unknown;
  store_name?: unknown;
};

const normalize = (value: unknown) =>
  String(value ?? "")
    .trim()
    .toLowerCase();

export function resolveTargetAccountRuleName(
  promotion: PromotionRuleTarget | null | undefined,
  scopeType: unknown,
  scopeValue: unknown,
  stores: StoreRuleContext[],
): string | null {
  const promotionType = normalize(promotion?.target_type).toUpperCase();
  const promotionValue = String(promotion?.target_value ?? "").trim();
  const normalizedPromotionValue = normalize(promotionValue);

  if (
    normalizedPromotionValue &&
    (promotionType === "ACCOUNT" || promotionType === "COMPANY_TAG")
  ) {
    const matchingStore = stores.find(
      (store) =>
        normalize(store.account) === normalizedPromotionValue ||
        normalize(store.company_tag) === normalizedPromotionValue,
    );
    if (matchingStore?.account) return String(matchingStore.account).trim();
    return promotionType === "ACCOUNT" ? promotionValue : null;
  }

  if (promotionType === "STORE_CODE" && normalizedPromotionValue) {
    const store = stores.find(
      (candidate) =>
        normalize(candidate.store_code) === normalizedPromotionValue,
    );
    return store?.account ? String(store.account).trim() : null;
  }

  const targetScope = normalize(scopeType).toUpperCase();
  const targetValue = String(scopeValue ?? "");
  if (targetScope === "ACCOUNT") return targetValue.trim() || null;
  if (targetScope !== "STORE_CODE") return null;

  const targetStore = stores.find(
    (store) => normalize(store.store_code) === normalize(targetValue),
  );
  return targetStore?.account ? String(targetStore.account).trim() : null;
}
