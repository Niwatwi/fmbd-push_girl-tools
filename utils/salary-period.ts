export function getSalaryPeriodForMonth(month: string) {
  const match = /^(\d{4})-(\d{2})$/.exec(month);
  if (!match) throw new Error("เดือนงวดจ่ายไม่ถูกต้อง");

  const year = Number(match[1]);
  const monthIndex = Number(match[2]) - 1;
  if (monthIndex < 0 || monthIndex > 11) {
    throw new Error("เดือนงวดจ่ายไม่ถูกต้อง");
  }

  const formatDate = (date: Date) => date.toISOString().slice(0, 10);
  const payrollStartDate = formatDate(
    new Date(Date.UTC(year, monthIndex - 1, 16)),
  );
  const payrollEndDate = formatDate(new Date(Date.UTC(year, monthIndex, 15)));
  const commissionStartDate = formatDate(
    new Date(Date.UTC(year, monthIndex - 1, 1)),
  );
  const commissionEndDate = formatDate(new Date(Date.UTC(year, monthIndex, 0)));

  return {
    payrollStartDate,
    payrollEndDate,
    commissionStartDate,
    commissionEndDate,
    kpiPeriodMonth: `${match[1]}-${match[2]}-01`,
  };
}

export function getMostRecentCompletedLegacyPgCycle(referenceDate = new Date()) {
  const localDate = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Bangkok",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(referenceDate);
  const [year, month, day] = localDate.split("-").map(Number);
  const today = new Date(Date.UTC(year, month - 1, day));
  const weekday = today.getUTCDay();
  let daysSinceFriday = (weekday - 5 + 7) % 7;

  if (weekday === 5 || weekday === 6) daysSinceFriday += 7;

  const friday = new Date(today);
  friday.setUTCDate(today.getUTCDate() - daysSinceFriday);
  const sunday = new Date(friday);
  sunday.setUTCDate(friday.getUTCDate() + 2);
  const formatDate = (date: Date) => date.toISOString().slice(0, 10);

  return {
    startDate: formatDate(friday),
    endDate: formatDate(sunday),
  };
}
