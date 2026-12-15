export type TargetScopeType = "EMPLOYEE" | "STORE_CODE" | "ACCOUNT";

export type TargetScopeContext = {
  user_id?: unknown;
  store_code?: unknown;
  account?: unknown;
  company_tag?: unknown;
};

type ScopedTarget = {
  scope_type?: unknown;
  scope_value?: unknown;
  target_scope_type?: unknown;
  target_scope_value?: unknown;
  store_code?: unknown;
  promotion_id?: unknown;
};

const normalize = (value: unknown) =>
  String(value ?? "")
    .trim()
    .toLowerCase();

export function normalizeTargetScopeType(value: unknown): TargetScopeType | null {
  const type = normalize(value).toUpperCase();
  if (type === "EMPLOYEE" || type === "USER_ID") return "EMPLOYEE";
  if (type === "STORE_CODE" || type === "STORE") return "STORE_CODE";
  if (type === "ACCOUNT" || type === "COMPANY_TAG") return "ACCOUNT";
  return null;
}

function scopeValues(
  type: TargetScopeType,
  context: TargetScopeContext,
): string[] {
  if (type === "EMPLOYEE") return [normalize(context.user_id)].filter(Boolean);
  if (type === "STORE_CODE")
    return [normalize(context.store_code)].filter(Boolean);
  return [context.account, context.company_tag].map(normalize).filter(Boolean);
}

export function findApplicableTarget<T extends ScopedTarget>(
  targets: T[],
  context: TargetScopeContext,
  promotionId?: unknown,
): T | null {
  const requestedPromotion = normalize(promotionId);
  const scopePriority: TargetScopeType[] = [
    "EMPLOYEE",
    "STORE_CODE",
    "ACCOUNT",
  ];

  for (const scopeType of scopePriority) {
    const values = new Set(scopeValues(scopeType, context));
    if (values.size === 0) continue;

    const candidates = targets.filter((target) => {
      const targetScope =
        normalizeTargetScopeType(
          target.target_scope_type ?? target.scope_type,
        ) || (target.store_code ? "STORE_CODE" : null);
      const targetValue =
        target.target_scope_value ?? target.scope_value ?? target.store_code;
      return targetScope === scopeType && values.has(normalize(targetValue));
    });

    const campaignTarget = candidates.find(
      (target) => normalize(target.promotion_id) === requestedPromotion,
    );
    if (campaignTarget) return campaignTarget;

    const standardTarget = candidates.find(
      (target) => !normalize(target.promotion_id),
    );
    if (standardTarget) return standardTarget;
  }

  return null;
}

export function getApplicableTargetPromotionIds(
  targets: ScopedTarget[],
  context: TargetScopeContext,
): string[] {
  const promotionIds = new Map<string, string>();
  for (const target of targets) {
    const promotionId = String(target.promotion_id ?? "").trim();
    const normalizedPromotionId = normalize(promotionId);
    if (normalizedPromotionId && !promotionIds.has(normalizedPromotionId)) {
      promotionIds.set(normalizedPromotionId, promotionId);
    }
  }

  return Array.from(promotionIds).flatMap(([normalizedId, promotionId]) => {
    const target = findApplicableTarget(targets, context, promotionId);
    return normalize(target?.promotion_id) === normalizedId ? [promotionId] : [];
  });
}

export function matchesPromotionTarget(
  promotion: { target_type?: unknown; target_value?: unknown },
  context: TargetScopeContext,
): boolean {
  const targetType = normalize(promotion.target_type).toUpperCase();
  if (targetType === "ALL") return true;

  const value = normalize(promotion.target_value);
  if (!value) return false;

  if (targetType === "EMPLOYEE" || targetType === "USER_ID") {
    return value === normalize(context.user_id);
  }
  if (targetType === "STORE_CODE") {
    return value === normalize(context.store_code);
  }
  if (targetType === "ACCOUNT" || targetType === "COMPANY_TAG") {
    return [context.account, context.company_tag].some(
      (storeValue) => value === normalize(storeValue),
    );
  }
  return false;
}
