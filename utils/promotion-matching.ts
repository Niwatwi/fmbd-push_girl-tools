type PromotionTarget = {
  target_type?: unknown;
  target_value?: unknown;
};

type StoreTarget = {
  store_code?: unknown;
  account?: unknown;
  company_tag?: unknown;
};

type PromotionStaffGroup = {
  staff_group?: unknown;
};

const normalize = (value: unknown) =>
  String(value ?? "")
    .trim()
    .toLowerCase();

export function matchesPromotionStoreTarget(
  promotion: PromotionTarget,
  store?: StoreTarget | null,
) {
  const targetType = normalize(promotion.target_type).toUpperCase();
  if (targetType === "ALL") return true;
  if (!store) return false;

  const targetValue = normalize(promotion.target_value);
  if (!targetValue) return false;

  if (targetType === "STORE_CODE") {
    return targetValue === normalize(store.store_code);
  }

  if (targetType === "COMPANY_TAG" || targetType === "ACCOUNT") {
    return [store.account, store.company_tag].some(
      (value) => normalize(value) === targetValue,
    );
  }

  return false;
}

export function matchesPromotionStaffGroup(
  promotion: PromotionStaffGroup,
  userStaffGroup?: unknown,
) {
  const promotionGroup = normalize(promotion.staff_group || "ALL").toUpperCase();
  const staffGroup = normalize(userStaffGroup).toUpperCase();
  if (promotionGroup === "ALL") return true;
  if (!staffGroup) return false;
  return (
    (promotionGroup === "PG" && staffGroup.startsWith("PG")) ||
    (promotionGroup === "BA" && staffGroup.startsWith("BA"))
  );
}
