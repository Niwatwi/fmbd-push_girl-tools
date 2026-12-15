export type MonthlyTargetProgress = {
  targetQty: number;
  creditedSales: number;
  scopeKeys: Set<string>;
  campaignNames: Set<string>;
};

export function recordMonthlyTargetProgress(
  cumulativeSalesByScope: Map<string, number>,
  progressByDate: Map<string, MonthlyTargetProgress>,
  input: {
    date: string;
    scopeKey: string;
    targetQty: number;
    creditedSales: number;
    campaignName?: string;
  },
) {
  if (!input.date || !input.scopeKey) {
    throw new Error("ข้อมูลขอบเขต Target รายเดือนไม่ครบ");
  }
  if (
    !Number.isFinite(input.targetQty) ||
    input.targetQty <= 0 ||
    !Number.isFinite(input.creditedSales) ||
    input.creditedSales < 0
  ) {
    throw new Error("ข้อมูล Target หรือยอดขายสะสมรายเดือนไม่ถูกต้อง");
  }

  const previousSales = cumulativeSalesByScope.get(input.scopeKey) || 0;
  const cumulativeSales = previousSales + input.creditedSales;
  const progress = progressByDate.get(input.date) || {
    targetQty: 0,
    creditedSales: 0,
    scopeKeys: new Set<string>(),
    campaignNames: new Set<string>(),
  };
  const scopeAlreadyCounted = progress.scopeKeys.has(input.scopeKey);

  if (!scopeAlreadyCounted) {
    progress.targetQty += input.targetQty;
    progress.creditedSales += cumulativeSales;
    progress.scopeKeys.add(input.scopeKey);
  } else {
    progress.creditedSales += input.creditedSales;
  }
  if (input.campaignName?.trim()) {
    progress.campaignNames.add(input.campaignName.trim());
  }

  cumulativeSalesByScope.set(input.scopeKey, cumulativeSales);
  progressByDate.set(input.date, progress);
}
