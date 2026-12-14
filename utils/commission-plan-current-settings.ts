type CommissionPlanReportSnapshot = {
  commission_plan_id?: number | string | null;
  commission_plan_name?: string | null;
  commission_plan_target_qty?: number | string | null;
  commission_plan_commission_rules?: unknown;
};

type CurrentPromotion = {
  commission_plan_id?: number | string | null;
  items?: Array<{
    item_scope?: string | null;
    credit_factor?: number | string | null;
    products?: { barcode?: string | null } | null;
    barcode?: string | null;
  }>;
};

type CurrentCommissionPlan = {
  name?: string | null;
  target_qty?: number | string | null;
  commission_rules?: unknown;
};

export function resolveCommissionPlanSettings(
  report: CommissionPlanReportSnapshot,
  promotion: CurrentPromotion | null | undefined,
  currentPlan: CurrentCommissionPlan | null | undefined,
) {
  if (promotion) {
    const planId = promotion.commission_plan_id ?? null;
    return {
      planId,
      name: planId ? String(currentPlan?.name || "") : "",
      targetQty: planId ? Number(currentPlan?.target_qty ?? 0) : 0,
      rules: planId ? (currentPlan?.commission_rules ?? null) : null,
    };
  }

  return {
    planId: report.commission_plan_id ?? null,
    name: String(report.commission_plan_name || ""),
    targetQty: Number(report.commission_plan_target_qty ?? 0),
    rules: report.commission_plan_commission_rules ?? null,
  };
}

export function getCurrentPromotionCreditFactor(
  product: { barcode?: string | null; credit_factor?: number | string | null },
  promotion: CurrentPromotion | null | undefined,
): number {
  const snapshotFactor = Number(product.credit_factor ?? 1);
  if (!promotion || !Array.isArray(promotion.items)) {
    return Number.isFinite(snapshotFactor) ? snapshotFactor : 1;
  }

  const barcode = String(product.barcode || "").trim();
  const item = promotion.items.find(
    (candidate) =>
      String(candidate.item_scope || "OUR").toUpperCase() !== "COMPETITOR" &&
      String(candidate.products?.barcode || candidate.barcode || "").trim() ===
        barcode,
  );
  if (!item) return 0;

  const currentFactor = Number(item.credit_factor ?? 1);
  return Number.isFinite(currentFactor) && currentFactor >= 0
    ? currentFactor
    : 0;
}
