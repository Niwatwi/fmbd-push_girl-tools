export interface CommissionPlanReportForPooling {
  userId: number | string;
  planId: number | string;
  planName?: string;
  monthKey: string;
  creditedSales: number;
  targetQty: number;
  rules: unknown;
  reportDate: string;
  storeCode?: string;
}

export interface PooledCommissionPlanPerformance {
  commissionPlanId: string;
  commissionPlanName: string;
  monthKey: string;
  creditedSales: number;
  targetQty: number;
  rules: unknown;
  lastDateKey: string;
  creditedSalesByStore: Map<string, number>;
  lastDateByStore: Map<string, string>;
}

export function aggregateCommissionPlanReports(
  reports: CommissionPlanReportForPooling[],
): PooledCommissionPlanPerformance[] {
  const performanceByKey = new Map<string, PooledCommissionPlanPerformance>();

  for (const report of reports) {
    const planId = String(report.planId);
    const key = `${report.userId}:${planId}:${report.monthKey}`;
    const performance = performanceByKey.get(key);
    if (performance) {
      performance.creditedSales += report.creditedSales;
      if (report.reportDate > performance.lastDateKey) {
        performance.lastDateKey = report.reportDate;
      }
      if (report.storeCode) {
        performance.creditedSalesByStore.set(
          report.storeCode,
          (performance.creditedSalesByStore.get(report.storeCode) || 0) +
            report.creditedSales,
        );
        if (
          report.reportDate >
          (performance.lastDateByStore.get(report.storeCode) || "")
        ) {
          performance.lastDateByStore.set(report.storeCode, report.reportDate);
        }
      }
      continue;
    }

    const creditedSalesByStore = new Map<string, number>();
    const lastDateByStore = new Map<string, string>();
    if (report.storeCode) {
      creditedSalesByStore.set(report.storeCode, report.creditedSales);
      lastDateByStore.set(report.storeCode, report.reportDate);
    }
    performanceByKey.set(key, {
      commissionPlanId: planId,
      commissionPlanName: report.planName || "",
      monthKey: report.monthKey,
      creditedSales: report.creditedSales,
      targetQty: report.targetQty,
      rules: report.rules,
      lastDateKey: report.reportDate,
      creditedSalesByStore,
      lastDateByStore,
    });
  }

  return Array.from(performanceByKey.values());
}

export function allocateCommissionByStore(
  totalCommission: number,
  creditedSalesByStore: Map<string, number>,
  expectedCreditedSales?: number,
): Map<string, number> {
  const stores = Array.from(creditedSalesByStore.entries())
    .filter(([, sales]) => Number.isFinite(sales) && sales > 0)
    .sort(([left], [right]) => left.localeCompare(right));
  const totalCreditedSales = stores.reduce((sum, [, sales]) => sum + sales, 0);
  if (!Number.isFinite(totalCommission) || totalCommission < 0) {
    throw new Error("ยอดคอมมิชชั่นสำหรับจัดสรรไม่ถูกต้อง");
  }
  if (
    expectedCreditedSales !== undefined &&
    Math.abs(totalCreditedSales - expectedCreditedSales) > 0.001
  ) {
    throw new Error("ไม่สามารถจัดสรรคอมมิชชั่นได้ เนื่องจากข้อมูลสาขาไม่ครบ");
  }
  if (totalCreditedSales <= 0) return new Map();

  const allocations = new Map<string, number>();
  let allocated = 0;
  stores.forEach(([storeCode, sales], index) => {
    const amount =
      index === stores.length - 1
        ? Math.round((totalCommission - allocated + Number.EPSILON) * 100) /
          100
        : Math.round(
            (totalCommission * (sales / totalCreditedSales) +
              Number.EPSILON) *
              100,
          ) / 100;
    allocations.set(storeCode, amount);
    allocated += amount;
  });
  return allocations;
}
