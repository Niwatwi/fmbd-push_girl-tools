export interface CommissionResult {
  totalSetsSold: number;
  totalPacksSold: number;
  baseSalary: number;
  incentiveAmount: number;
  totalEarning: number;
  achievementPercent: number;
  tierStatus: string;
  nextTierDifference: number;
}

function roundCommissionAmount(amount: number): number {
  return Math.round((amount + Number.EPSILON) * 1000) / 1000;
}

export function calculatePromotionCommission(
  creditedSales: number,
  targetQty: number,
  rules: any,
): CommissionResult {
  const achievementPercent =
    targetQty > 0 ? (creditedSales / targetQty) * 100 : 0;
  const tiers = Array.isArray(rules?.tiers) ? rules.tiers : [];
  const eligibleTiers = tiers
    .filter((tier: any) => {
      const hasQuantityThreshold =
        tier.min_credited_qty !== null &&
        tier.min_credited_qty !== undefined &&
        tier.min_credited_qty !== "";
      const achieved = hasQuantityThreshold
        ? creditedSales >= Number(tier.min_credited_qty)
        : Number(tier.achievement_percent) <= achievementPercent;
      return achieved && Number.isFinite(Number(tier.payout));
    })
    .sort(
      (a: any, b: any) =>
        Number(a.achievement_percent) - Number(b.achievement_percent),
    );
  const topTier = eligibleTiers[eligibleTiers.length - 1];
  const step = rules?.step || {};
  const hasQuantitySteps =
    step.start_qty !== null &&
    step.start_qty !== undefined &&
    step.step_qty !== null &&
    step.step_qty !== undefined;
  const stepStart = Number(
    hasQuantitySteps ? step.start_qty : step.start_percent || 0,
  );
  const stepSize = Number(
    hasQuantitySteps ? step.step_qty : step.step_percent || 0,
  );
  const stepPayout = Number(step.payout || 0);
  const extraSteps =
    stepSize > 0 &&
    (hasQuantitySteps ? creditedSales : achievementPercent) > stepStart
      ? Math.floor(
          ((hasQuantitySteps ? creditedSales : achievementPercent) -
            stepStart) /
            stepSize,
        )
      : 0;
  const incentiveAmount = roundCommissionAmount(
    Number(topTier?.payout || 0) + extraSteps * stepPayout,
  );
  const nextTierQuantities = tiers
    .map((tier: any) => {
      const hasQuantityThreshold =
        tier.min_credited_qty !== null &&
        tier.min_credited_qty !== undefined &&
        tier.min_credited_qty !== "";
      return hasQuantityThreshold
        ? Number(tier.min_credited_qty)
        : (targetQty * Number(tier.achievement_percent || 0)) / 100;
    })
    .filter((quantity: number) => quantity > creditedSales);
  if (stepSize > 0) {
    const nextBonusQuantity =
      (creditedSales < stepStart
        ? stepStart
        : stepStart + (extraSteps + 1) * stepSize) || 0;
    if (nextBonusQuantity > creditedSales) {
      nextTierQuantities.push(nextBonusQuantity);
    }
  }
  const tierStatus = topTier
    ? `${achievementPercent.toFixed(1)}% · ${incentiveAmount.toLocaleString()}฿`
    : `ยังไม่ถึงเกณฑ์ (${achievementPercent.toFixed(1)}%)`;

  return {
    totalSetsSold: creditedSales,
    totalPacksSold: creditedSales,
    baseSalary: 0,
    incentiveAmount,
    totalEarning: incentiveAmount,
    achievementPercent: Number(achievementPercent.toFixed(2)),
    tierStatus,
    nextTierDifference:
      nextTierQuantities.length > 0
        ? Math.max(0, Math.min(...nextTierQuantities) - creditedSales)
        : 0,
  };
}
