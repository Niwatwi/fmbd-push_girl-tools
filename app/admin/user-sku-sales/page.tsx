"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Calendar,
  Download,
  PackageSearch,
  Printer,
  RefreshCw,
  Search,
  Users,
} from "lucide-react";
import ExcelJS from "exceljs";
import { saveAs } from "file-saver";
import Swal from "sweetalert2";
import ReportChartBuilder, {
  type ReportChartDimension,
  type ReportChartMetric,
} from "@/app/components/ReportChartBuilder";
import {
  getAdminSalarySummaryReportAction,
  getAdminUserSkuSalesReportAction,
} from "@/app/dashboard/actions";
import { getSalaryPeriodForMonth } from "@/utils/salary-period";

function getLocalDateInputValue(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

const today = getLocalDateInputValue(new Date());
const defaultExpensePeriod = getSalaryPeriodForMonth(today.slice(0, 7));
const getProductKey = (product: any) =>
  product.key || product.skuCode || product.barcode;
const roundSalesCount = (value: number | null | undefined) =>
  value == null ? null : Math.round(value);
const formatSalesCount = (value: number | null | undefined) =>
  roundSalesCount(value)?.toLocaleString("th-TH") ?? "-";

const USER_SKU_CHART_DIMENSIONS: ReportChartDimension[] = [
  { key: "user", label: "พนักงาน" },
  { key: "empId", label: "รหัสพนักงาน" },
  { key: "store", label: "สาขา" },
  { key: "skuCode", label: "SKU บริษัท" },
];

const USER_SKU_CHART_METRICS: ReportChartMetric[] = [
  { key: "salesQty", label: "จำนวนขาย", aggregation: "sum" },
  { key: "salesAmount", label: "มูลค่าขาย (บาท)", aggregation: "sum" },
  { key: "unitPrice", label: "ราคาขายเฉลี่ย (บาท)", aggregation: "average" },
];

export default function AdminUserSkuSalesPage() {
  const [data, setData] = useState<any[]>([]);
  const [salaryData, setSalaryData] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [expenseWarning, setExpenseWarning] = useState("");
  const [startDate, setStartDate] = useState(
    defaultExpensePeriod.payrollStartDate,
  );
  const [endDate, setEndDate] = useState(defaultExpensePeriod.payrollEndDate);
  const [search, setSearch] = useState("");
  const [selectedUserId, setSelectedUserId] = useState("ALL");

  const loadData = async () => {
    setLoading(true);
    try {
      const params = { startDate, endDate };
      const [result, salaryResult] = await Promise.all([
        getAdminUserSkuSalesReportAction(params),
        getAdminSalarySummaryReportAction({
          ...params,
          commissionStartDate: startDate,
          commissionEndDate: endDate,
        }),
      ]);
      if (!result.success) {
        throw new Error(result.message || "ไม่สามารถโหลดสรุปยอดขายราย SKU ได้");
      }
      setData(result.data || []);
      setProducts(result.products || []);
      setSalaryData(salaryResult.success ? salaryResult.data || [] : []);
      setExpenseWarning(
        salaryResult.success
          ? ""
          : salaryResult.message || "โหลดข้อมูลค่าแรงและคอมมิชชั่นไม่สำเร็จ",
      );
    } catch (error) {
      Swal.fire(
        "โหลดข้อมูลไม่สำเร็จ",
        error instanceof Error ? error.message : "กรุณาลองใหม่อีกครั้ง",
        "error",
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [startDate, endDate]);

  const filteredData = useMemo(() => {
    const keyword = search.trim().toLocaleLowerCase();
    return data.filter((item) => {
      const matchesUser =
        selectedUserId === "ALL" || String(item.userId) === selectedUserId;
      const matchesSearch =
        !keyword ||
        [item.displayName, item.empId, item.storeName, item.userId].some(
          (value) =>
            String(value || "")
              .toLocaleLowerCase()
              .includes(keyword),
        );
      return matchesUser && matchesSearch;
    });
  }, [data, search, selectedUserId]);

  const totalSalesQty = filteredData.reduce(
    (sum, item) => sum + Number(item.totalSalesQty || 0),
    0,
  );
  const totalSalesAmount = filteredData.reduce(
    (sum, item) => sum + Number(item.totalSalesAmount || 0),
    0,
  );

  const salaryByUser = useMemo(
    () =>
      new Map(
        salaryData.map((item) => [String(item.userId ?? item.userEmpId), item]),
      ),
    [salaryData],
  );

  const userSummaries = useMemo(
    () =>
      filteredData.map((item) => {
        const expense = salaryByUser.get(String(item.userId));
        const dailyExpenseByDate = new Map(
          (expense?.dailyBreakdown || []).map((day: any) => [day.date, day]),
        );
        const baseWage = Number(expense?.totalDailyWage || 0);
        const commission = Number(expense?.totalCommission || 0);
        const totalExpense = baseWage + commission;
        const revenue = Number(item.totalSalesAmount || 0);
        const hasExpense = Boolean(expense);
        const netProfit = hasExpense ? revenue - totalExpense : null;

        return {
          ...item,
          expenseAvailable: hasExpense,
          baseWage,
          commission,
          totalExpense,
          netProfit,
          expensePercent:
            hasExpense && revenue > 0 ? (totalExpense / revenue) * 100 : null,
          profitMargin:
            hasExpense && revenue > 0 && netProfit !== null
              ? (netProfit / revenue) * 100
              : null,
          dailySales: (item.dailySalesByDate || []).map((day: any) => {
            const commissionDetail = dailyExpenseByDate.get(day.date) as any;
            const dailyBaseWage = hasExpense
              ? Number(commissionDetail?.baseWage || 0)
              : null;
            const dailyCommission =
              hasExpense && commissionDetail
                ? Number(commissionDetail.commission || 0)
                : null;
            const dailyTotalExpense =
              dailyBaseWage !== null && dailyCommission !== null
                ? dailyBaseWage + dailyCommission
                : null;
            const dailyNetProfit =
              dailyTotalExpense === null
                ? null
                : Number(day.salesAmount || 0) - dailyTotalExpense;
            return {
              ...day,
              stores: (day.stores || []).map((store: any) => ({
                ...store,
                productLines: products
                  .map((product) => {
                    const sales = store.salesBySku?.[getProductKey(product)];
                    return {
                      product,
                      quantity: Number(sales?.quantity || 0),
                      creditedQty: Number(sales?.creditedQty || 0),
                      amount: Number(sales?.amount || 0),
                    };
                  })
                  .filter((line) => line.quantity !== 0 || line.amount !== 0),
              })),
              targetQty: commissionDetail?.targetQty ?? null,
              creditedSales: commissionDetail?.creditedSales ?? null,
              achievementPercent: commissionDetail?.achievementPercent ?? null,
              targetPeriod: commissionDetail?.targetPeriod ?? null,
              planTargetQty: commissionDetail?.planTargetQty ?? null,
              planCreditedSales: commissionDetail?.planCreditedSales ?? null,
              campaignName: commissionDetail?.campaignName || "",
              baseWage: dailyBaseWage,
              commission: dailyCommission,
              totalExpense: dailyTotalExpense,
              netProfit: dailyNetProfit,
              expensePercent:
                dailyTotalExpense !== null && Number(day.salesAmount || 0) > 0
                  ? (dailyTotalExpense / Number(day.salesAmount)) * 100
                  : null,
              profitMargin:
                dailyNetProfit !== null && Number(day.salesAmount || 0) > 0
                  ? (dailyNetProfit / Number(day.salesAmount)) * 100
                  : null,
            };
          }),
          productLines: products
            .map((product) => {
              const sales = item.salesBySku?.[getProductKey(product)];
              return {
                product,
                quantity: Number(sales?.quantity || 0),
                creditedQty: Number(sales?.creditedQty || 0),
                amount: Number(sales?.amount || 0),
              };
            })
            .filter((line) => line.quantity !== 0 || line.amount !== 0),
        };
      }),
    [filteredData, products, salaryByUser],
  );

  const dailyPivotGroups = useMemo(() => {
    const groups = new Map<string, any>();
    userSummaries.forEach((item) => {
      item.dailySales.forEach((day: any) => {
        const group = groups.get(day.date) || {
          date: day.date,
          users: [],
          salesQty: 0,
          salesAmount: 0,
          targetQty: 0,
          creditedSales: 0,
          planTargetQty: 0,
          planCreditedSales: 0,
          hasPlanTarget: false,
          hasTarget: false,
          baseWage: 0,
          commission: 0,
          expensesAvailable: true,
        };
        group.users.push({ item, day });
        group.salesQty += Number(day.salesQty || 0);
        group.salesAmount += Number(day.salesAmount || 0);
        if (day.targetQty !== null) {
          group.targetQty += Number(day.targetQty || 0);
          group.hasTarget = true;
        }
        group.creditedSales += Number(day.creditedSales || 0);
        if (day.planTargetQty !== null) {
          group.planTargetQty += Number(day.planTargetQty || 0);
          group.hasPlanTarget = true;
        }
        if (day.planCreditedSales !== null) {
          group.planCreditedSales += Number(day.planCreditedSales || 0);
        }
        group.baseWage += Number(day.baseWage || 0);
        group.commission += Number(day.commission || 0);
        group.expensesAvailable &&= day.totalExpense !== null;
        groups.set(day.date, group);
      });
    });
    return Array.from(groups.values())
      .map((group) => {
        group.totalExpense = group.expensesAvailable
          ? group.baseWage + group.commission
          : null;
        group.netProfit =
          group.totalExpense === null
            ? null
            : group.salesAmount - group.totalExpense;
        group.expensePercent =
          group.totalExpense !== null && group.salesAmount > 0
            ? (group.totalExpense / group.salesAmount) * 100
            : null;
        group.profitMargin =
          group.netProfit !== null && group.salesAmount > 0
            ? (group.netProfit / group.salesAmount) * 100
            : null;
        group.achievementPercent =
          group.hasTarget && group.targetQty > 0
            ? (group.creditedSales / group.targetQty) * 100
            : group.hasTarget
              ? 0
              : null;
        return group;
      })
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [userSummaries]);

  const totalBaseWage = userSummaries.reduce(
    (sum, item) => sum + (item.expenseAvailable ? item.baseWage : 0),
    0,
  );
  const totalCommission = userSummaries.reduce(
    (sum, item) => sum + (item.expenseAvailable ? item.commission : 0),
    0,
  );
  const totalExpense = totalBaseWage + totalCommission;
  const usersMissingExpense = userSummaries.filter(
    (item) => !item.expenseAvailable,
  ).length;
  const totalProfit =
    usersMissingExpense === 0 ? totalSalesAmount - totalExpense : null;
  const totalExpensePercent =
    totalSalesAmount > 0 ? (totalExpense / totalSalesAmount) * 100 : null;
  const totalProfitMargin =
    totalProfit !== null && totalSalesAmount > 0
      ? (totalProfit / totalSalesAmount) * 100
      : null;

  const userSkuChartRows = useMemo(
    () =>
      filteredData.flatMap((item) =>
        products.map((product) => {
          const sales = item.salesBySku?.[getProductKey(product)];
          const salesQty = Number(sales?.quantity || 0);
          const creditedQty = Number(sales?.creditedQty || 0);
          const salesAmount = Number(sales?.amount || 0);
          return {
            user: item.displayName || item.empId || "ไม่ระบุพนักงาน",
            empId: item.empId || "ไม่ระบุรหัส",
            store: item.storeName || "ไม่ระบุสาขา",
            skuCode: getProductKey(product),
            salesQty,
            salesAmount,
            unitPrice: creditedQty > 0 ? salesAmount / creditedQty : null,
          };
        }),
      ),
    [filteredData, products],
  );

  const exportToExcel = async () => {
    if (userSummaries.length === 0) {
      Swal.fire("ไม่มีข้อมูล", "ไม่พบยอดขายสำหรับส่งออก", "warning");
      return;
    }

    try {
      const workbook = new ExcelJS.Workbook();
      workbook.creator = "Riverpro Intertrade";
      workbook.created = new Date();

      const pivot = workbook.addWorksheet("Pivot User-SKU");
      const pivotColumnDefinitions: any[] = [
        { header: "วันที่", key: "date", width: 18 },
        { header: "User", key: "displayName", width: 32 },
        { header: "สาขา", key: "storeName", width: 28 },
        { header: "สินค้า", key: "productName", width: 38 },
        { header: "SKU บริษัท", key: "skuCode", width: 20 },
        { header: "จำนวนขาย", key: "quantity", width: 14 },
        { header: "นับเข้า Target", key: "creditedQty", width: 16 },
        { header: "ยอดขาย (บาท)", key: "salesAmount", width: 18 },
        { header: "Target รอบสาขา (ชิ้น)", key: "targetQty", width: 19 },
        { header: "Target แผน (ชิ้น)", key: "planTargetQty", width: 17 },
        { header: "ยอดสะสมแผน", key: "planCreditedSales", width: 17 },
        { header: "ทำได้ (%)", key: "achievementPercent", width: 14 },
        { header: "ค่าแรง (บาท)", key: "baseWage", width: 16 },
        { header: "คอมมิชชั่น (บาท)", key: "commission", width: 18 },
        { header: "ค่าใช้จ่ายรวม (บาท)", key: "totalExpense", width: 20 },
        { header: "รายจ่าย/ยอดขาย (%)", key: "expensePercent", width: 20 },
        { header: "กำไร/ขาดทุน (บาท)", key: "netProfit", width: 21 },
        { header: "กำไร/ขาดทุน (%)", key: "profitMargin", width: 20 },
      ];
      pivot.columns = pivotColumnDefinitions.map(({ key, width }) => ({
        key,
        width,
      }));
      pivot.addRow({
        rowType: `ช่วงวันที่ ${startDate} ถึง ${endDate}`,
      });
      pivot.mergeCells(1, 1, 1, pivot.columnCount);
      pivot.getRow(1).font = { bold: true, size: 12 };
      pivot.addRow(pivotColumnDefinitions.map((column) => column.header));

      dailyPivotGroups.forEach((group) => {
        pivot.addRow({ date: `วันที่ ${group.date}` });
        group.users.forEach(({ item, day }: any) => {
          pivot.addRow({
            displayName: `${item.displayName || "ไม่ระบุพนักงาน"} (${item.empId || "-"})`,
          });
          day.stores.forEach((store: any) => {
            pivot.addRow({ storeName: store.storeName || "ไม่ระบุสาขา" });
            store.productLines.forEach(({ product, quantity, creditedQty, amount }: any) => {
              pivot.addRow({
                storeName: store.storeName || "ไม่ระบุสาขา",
                productName: product.name,
                skuCode: getProductKey(product),
                quantity,
                creditedQty,
                salesAmount: amount,
              });
            });
          });
          pivot.addRow({
            displayName: "รวม User (รายวัน)",
            productName: "รวมทุกสาขา/สินค้า",
            quantity: day.salesQty,
            salesAmount: day.salesAmount,
            targetQty: day.targetQty,
            planTargetQty: day.planTargetQty,
            planCreditedSales: roundSalesCount(day.planCreditedSales),
            achievementPercent: day.achievementPercent,
            baseWage: day.baseWage,
            commission: day.commission,
            totalExpense: day.totalExpense,
            expensePercent: day.expensePercent,
            netProfit: day.netProfit,
            profitMargin: day.profitMargin,
          });
        });
        pivot.addRow({
          displayName: "รวมรายวัน",
          productName: "รวมทุก User",
          quantity: group.salesQty,
          salesAmount: group.salesAmount,
          targetQty: group.hasTarget ? group.targetQty : null,
          planTargetQty: group.hasPlanTarget ? group.planTargetQty : null,
          planCreditedSales: group.hasPlanTarget
            ? roundSalesCount(group.planCreditedSales)
            : null,
          achievementPercent: group.achievementPercent,
          baseWage: group.expensesAvailable ? group.baseWage : null,
          commission: group.expensesAvailable ? group.commission : null,
          totalExpense: group.totalExpense,
          expensePercent: group.expensePercent,
          netProfit: group.netProfit,
          profitMargin: group.profitMargin,
        });
      });

      userSummaries.forEach((item) => {
        pivot.addRow({
          date: `${startDate} ถึง ${endDate}`,
          displayName: `รวม User (ช่วงวันที่): ${item.displayName || "ไม่ระบุพนักงาน"}`,
          storeName: item.storeName || "ไม่ระบุสาขา",
          productName: "รวมทุกสินค้า",
          quantity: item.totalSalesQty || 0,
          salesAmount: item.totalSalesAmount || 0,
          baseWage: item.expenseAvailable ? item.baseWage : null,
          commission: item.expenseAvailable ? item.commission : null,
          totalExpense: item.expenseAvailable ? item.totalExpense : null,
          expensePercent: item.expensePercent,
          netProfit: item.netProfit,
          profitMargin: item.profitMargin,
        });
      });

      pivot.addRow({
        date: "Grand Total",
        quantity: totalSalesQty,
        salesAmount: totalSalesAmount,
        baseWage: usersMissingExpense === 0 ? totalBaseWage : null,
        commission: usersMissingExpense === 0 ? totalCommission : null,
        totalExpense: usersMissingExpense === 0 ? totalExpense : null,
        expensePercent: usersMissingExpense === 0 ? totalExpensePercent : null,
        netProfit: totalProfit,
        profitMargin: totalProfitMargin,
      });

      const userSummary = workbook.addWorksheet("สรุปค่าใช้จ่าย User");
      userSummary.columns = [
        { header: "รหัสพนักงาน", key: "empId", width: 18 },
        { header: "ชื่อพนักงาน", key: "displayName", width: 28 },
        { header: "สาขา", key: "storeName", width: 28 },
        { header: "จำนวนขาย", key: "quantity", width: 14 },
        { header: "ยอดขาย (บาท)", key: "salesAmount", width: 18 },
        { header: "ค่าแรง (บาท)", key: "baseWage", width: 16 },
        { header: "คอมมิชชั่น (บาท)", key: "commission", width: 18 },
        { header: "ค่าใช้จ่ายรวม (บาท)", key: "totalExpense", width: 20 },
        { header: "รายจ่าย/ยอดขาย (%)", key: "expensePercent", width: 20 },
        { header: "กำไร/ขาดทุน (บาท)", key: "netProfit", width: 21 },
        { header: "กำไร/ขาดทุน (%)", key: "profitMargin", width: 20 },
        { header: "สถานะค่าใช้จ่าย", key: "expenseStatus", width: 32 },
      ];
      userSummaries.forEach((item) => {
        userSummary.addRow({
          empId: item.empId || "-",
          displayName: item.displayName || "-",
          storeName: item.storeName || "-",
          quantity: item.totalSalesQty || 0,
          salesAmount: item.totalSalesAmount || 0,
          baseWage: item.expenseAvailable ? item.baseWage : null,
          commission: item.expenseAvailable ? item.commission : null,
          totalExpense: item.expenseAvailable ? item.totalExpense : null,
          expensePercent: item.expensePercent,
          netProfit: item.netProfit,
          profitMargin: item.profitMargin,
          expenseStatus: item.expenseAvailable
            ? "ครบ"
            : "ไม่พบข้อมูลลงเวลาในช่วงนี้",
        });
      });
      userSummary.addRow({
        displayName: "รวมทั้งหมด",
        quantity: totalSalesQty,
        salesAmount: totalSalesAmount,
        baseWage: usersMissingExpense === 0 ? totalBaseWage : null,
        commission: usersMissingExpense === 0 ? totalCommission : null,
        totalExpense: usersMissingExpense === 0 ? totalExpense : null,
        expensePercent: usersMissingExpense === 0 ? totalExpensePercent : null,
        netProfit: totalProfit,
        profitMargin: totalProfitMargin,
        expenseStatus:
          usersMissingExpense === 0
            ? "ครบทุก User"
            : `ค่าใช้จ่ายขาด ${usersMissingExpense} User`,
      });

      const dailySheet = workbook.addWorksheet("รายวัน User-Target");
      dailySheet.columns = [
        { header: "วันที่", key: "date", width: 14 },
        { header: "รหัสพนักงาน", key: "empId", width: 18 },
        { header: "ชื่อพนักงาน", key: "displayName", width: 28 },
        { header: "สาขา", key: "storeName", width: 28 },
        { header: "จำนวนขาย", key: "salesQty", width: 14 },
        { header: "ยอดขาย (บาท)", key: "salesAmount", width: 18 },
        { header: "Target รอบสาขา (ชิ้น)", key: "targetQty", width: 19 },
        { header: "ยอดสะสม Target (ช่วงที่เลือก)", key: "creditedSales", width: 25 },
        { header: "ทำได้ (%)", key: "achievementPercent", width: 14 },
        { header: "Target แผน (ชิ้น)", key: "planTargetQty", width: 17 },
        { header: "ยอดสะสมแผน", key: "planCreditedSales", width: 17 },
        { header: "คอมมิชชั่น (บาท)", key: "commission", width: 18 },
        { header: "รอบ Target", key: "targetPeriod", width: 16 },
        { header: "สถานะ", key: "status", width: 32 },
      ];
      userSummaries.forEach((item) => {
        item.dailySales.forEach((day: any) => {
          dailySheet.addRow({
            date: day.date,
            empId: item.empId || "-",
            displayName: item.displayName || "-",
            storeName: day.storeName || item.storeName || "-",
            salesQty: day.salesQty,
            salesAmount: day.salesAmount,
            targetQty: day.targetQty,
            creditedSales: roundSalesCount(day.creditedSales),
            achievementPercent: day.achievementPercent,
            planTargetQty: day.planTargetQty,
            planCreditedSales: roundSalesCount(day.planCreditedSales),
            commission: day.commission,
            targetPeriod:
              day.targetPeriod === "MONTHLY"
                ? "รายเดือน"
                : day.targetPeriod === "DAILY"
                  ? "รายวัน"
                  : "-",
            status: [
              day.campaignName,
              day.targetPeriod === "MONTHLY"
                ? "รายเดือน · สะสมช่วงที่เลือก"
                : day.targetPeriod === "DAILY"
                  ? "รายวัน"
                  : "",
              day.planTargetQty !== null
                ? `ปิดรอบแผน ${Number(day.planTargetQty).toLocaleString()} ชิ้น`
                : "",
              !item.expenseAvailable
                ? "ไม่พบข้อมูลลงเวลา/คอมมิชชั่น"
                : day.commission === null
                  ? "ไม่มีข้อมูลคอมมิชชั่นสำหรับวันนี้"
                  : day.targetQty === null
                    ? "ไม่มีข้อมูล Target สำหรับวันนี้"
                    : day.achievementPercent >= 100
                      ? "ถึง Target"
                      : "ยังไม่ถึง Target",
            ]
              .filter(Boolean)
              .join(" · "),
          });
        });
      });

      const detail = workbook.addWorksheet("รายละเอียด User-SKU");
      detail.columns = [
        { header: "รหัสพนักงาน", key: "empId", width: 18 },
        { header: "ชื่อพนักงาน", key: "displayName", width: 28 },
        { header: "สาขา", key: "storeName", width: 28 },
        { header: "SKU บริษัท", key: "skuCode", width: 20 },
        { header: "Barcode", key: "barcode", width: 18 },
        { header: "สินค้า", key: "productName", width: 38 },
        { header: "จำนวนขาย", key: "quantity", width: 14 },
        { header: "นับเข้า Target", key: "creditedQty", width: 16 },
        { header: "ยอดขาย (บาท)", key: "salesAmount", width: 18 },
      ];
      userSummaries.forEach((item) => {
        item.productLines.forEach(({ product, quantity, creditedQty, amount }: any) => {
          detail.addRow({
            empId: item.empId || "-",
            displayName: item.displayName || "-",
            storeName: item.storeName || "-",
            skuCode: getProductKey(product),
            barcode: product.barcode,
            productName: product.name,
            quantity,
            creditedQty,
            salesAmount: amount,
          });
        });
      });

      [pivot, userSummary, dailySheet, detail].forEach((sheet) => {
        const headerRow = sheet === pivot ? 2 : 1;
        sheet.views = [{ state: "frozen", ySplit: headerRow }];
        const header = sheet.getRow(headerRow);
        header.font = { bold: true, color: { argb: "FFFFFFFF" } };
        header.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: "FF155E75" },
        };
        header.alignment = {
          vertical: "middle",
          horizontal: "center",
          wrapText: true,
        };
        header.height = 32;
        sheet.autoFilter = {
          from: { row: headerRow, column: 1 },
          to: { row: sheet.rowCount, column: sheet.columnCount },
        };
        sheet.eachRow((row, rowNumber) => {
          if (rowNumber <= headerRow) return;
          row.alignment = { vertical: "middle", wrapText: rowNumber < 3 };
          if (
            String(row.getCell(2).value || "").startsWith("รวม") ||
            row.getCell(1).value === "Grand Total"
          ) {
            row.font = { bold: true };
            row.fill = {
              type: "pattern",
              pattern: "solid",
              fgColor: { argb: "FFE0F2FE" },
            };
          }
        });
      });

      [pivot, userSummary].forEach((sheet) => {
        (sheet === pivot
          ? [7, 10, 11, 12, 14]
          : [9, 10, 11, 12, 13, 14, 15]
        ).forEach((column) => {
          if (column <= sheet.columnCount) {
            sheet.getColumn(column).numFmt = "#,##0.00;[Red]-#,##0.00;0";
          }
        });
      });
      pivot.getColumn(6).numFmt = "#,##0.##;[Red]-#,##0.##;0";
      pivot.getColumn(8).numFmt = "#,##0.##;[Red]-#,##0.##;0";
      pivot.getColumn(9).numFmt = '0.00"%"';
      pivot.getColumn(13).numFmt = '0.00"%"';
      pivot.getColumn(15).numFmt = '0.00"%"';
      userSummary.getColumn(9).numFmt = '0.00"%"';
      userSummary.getColumn(11).numFmt = '0.00"%"';
      dailySheet.getColumn(6).numFmt = "#,##0.00;[Red]-#,##0.00;0";
      dailySheet.getColumn(9).numFmt = '0.00"%"';
      dailySheet.getColumn(10).numFmt = "#,##0.00;[Red]-#,##0.00;0";

      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      saveAs(blob, `PG_User_SKU_Sales_${startDate}_${endDate}.xlsx`);
    } catch (error) {
      Swal.fire(
        "Export ไม่สำเร็จ",
        error instanceof Error ? error.message : "กรุณาลองใหม่อีกครั้ง",
        "error",
      );
    }
  };

  return (
    <main className="min-h-screen bg-slate-100 p-4 text-slate-800 sm:p-6">
      <div className="mx-auto max-w-[1500px] space-y-5">
        <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-cyan-800 p-3 text-white">
              <PackageSearch size={22} />
            </div>
            <div>
              <h1 className="text-base font-black">
                สรุปยอดขายราย User แยก SKU
              </h1>
              <p className="mt-1 text-xs text-slate-500">
                สรุปยอดจากรายงานกิจกรรมตามช่วงวันที่
                เพื่อพิจารณาอนุมัติและส่งบัญชี
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 no-print">
            <Link
              href="/admin"
              className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold hover:bg-slate-100"
            >
              <ArrowLeft size={14} /> หน้าหลัก Admin
            </Link>
            <button
              onClick={exportToExcel}
              disabled={loading || filteredData.length === 0}
              className="flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Download size={14} /> Export Excel
            </button>
            <button
              onClick={() => window.print()}
              className="flex items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-2 text-xs font-bold text-white hover:bg-slate-900"
            >
              <Printer size={14} /> PDF / ปริ้นท์
            </button>
            <button
              onClick={loadData}
              title="รีเฟรชข้อมูล"
              className={`rounded-lg border border-slate-200 p-2 hover:bg-slate-50 ${loading ? "animate-spin" : ""}`}
            >
              <RefreshCw size={16} />
            </button>
          </div>
        </header>

        <section className="flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-4 no-print">
          <label className="text-xs font-bold text-slate-600">
            <span className="mb-1 flex items-center gap-1.5">
              <Calendar size={14} /> ตั้งแต่วันที่
            </span>
            <input
              type="date"
              value={startDate}
              onChange={(event) => setStartDate(event.target.value)}
              className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2"
            />
          </label>
          <label className="text-xs font-bold text-slate-600">
            <span className="mb-1 block">ถึงวันที่</span>
            <input
              type="date"
              value={endDate}
              onChange={(event) => setEndDate(event.target.value)}
              className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2"
            />
          </label>
          <label className="text-xs font-bold text-slate-600">
            <span className="mb-1 block">พนักงาน</span>
            <select
              value={selectedUserId}
              onChange={(event) => setSelectedUserId(event.target.value)}
              className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2"
            >
              <option value="ALL">พนักงานทุกคน</option>
              {Array.from(
                new Map(
                  data.map((item) => [String(item.userId), item]),
                ).values(),
              ).map((item) => (
                <option key={String(item.userId)} value={String(item.userId)}>
                  {item.displayName} ({item.empId || item.userId})
                </option>
              ))}
            </select>
          </label>
          <label className="relative min-w-[240px] flex-1 text-xs font-bold text-slate-600">
            <span className="mb-1 block">ค้นหาพนักงานหรือสาขา</span>
            <Search
              size={15}
              className="absolute bottom-2.5 left-3 text-slate-400"
            />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="ชื่อ, รหัสพนักงาน, สาขา"
              className="w-full rounded-lg border border-slate-300 bg-slate-50 py-2 pl-9 pr-3"
            />
          </label>
          {startDate > endDate && (
            <p className="text-xs font-bold text-rose-600">
              วันที่เริ่มต้นต้องไม่เกินวันที่สิ้นสุด
            </p>
          )}
        </section>

        <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4">
            <Users className="text-cyan-800" size={20} />
            <div>
              <p className="text-[11px] font-bold text-slate-500">จำนวน User</p>
              <p className="text-lg font-black">
                {filteredData.length.toLocaleString()} คน
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4">
            <PackageSearch className="text-emerald-700" size={20} />
            <div>
              <p className="text-[11px] font-bold text-slate-500">
                ยอดขายรวมทุก SKU
              </p>
              <p className="text-lg font-black">
                {totalSalesQty.toLocaleString()} ชิ้น/แพ็ค
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4">
            <span className="text-lg font-black text-amber-700">฿</span>
            <div>
              <p className="text-[11px] font-bold text-slate-500">
                มูลค่าตามราคาที่บันทึก
              </p>
              <p className="text-lg font-black">
                {totalSalesAmount.toLocaleString()} บาท
              </p>
            </div>
          </div>
        </section>

        <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-[11px] font-bold text-slate-500">ค่าแรงรวม</p>
            <p className="mt-1 text-lg font-black">
              {usersMissingExpense === 0
                ? `${totalBaseWage.toLocaleString()} บาท`
                : "ข้อมูลไม่ครบ"}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-[11px] font-bold text-slate-500">
              คอมมิชชั่นรวม
            </p>
            <p className="mt-1 text-lg font-black">
              {usersMissingExpense === 0
                ? `${totalCommission.toLocaleString()} บาท`
                : "ข้อมูลไม่ครบ"}
            </p>
          </div>
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
            <p className="text-[11px] font-bold text-amber-800">
              ค่าใช้จ่ายรวม
            </p>
            <p className="mt-1 text-lg font-black text-amber-900">
              {usersMissingExpense === 0
                ? `${totalExpense.toLocaleString()} บาท`
                : "ข้อมูลไม่ครบ"}
            </p>
            <p className="text-[10px] font-bold text-amber-800">
              รายจ่าย/ยอดขาย{" "}
              {totalExpensePercent === null
                ? "-"
                : `${totalExpensePercent.toFixed(2)}%`}
            </p>
          </div>
          <div
            className={`rounded-xl border p-4 ${totalProfit === null ? "border-slate-200 bg-white" : totalProfit >= 0 ? "border-emerald-200 bg-emerald-50" : "border-rose-200 bg-rose-50"}`}
          >
            <p className="text-[11px] font-bold text-slate-500">
              กำไร/ขาดทุนสุทธิ
            </p>
            <p
              className={`mt-1 text-lg font-black ${totalProfit === null ? "text-slate-500" : totalProfit >= 0 ? "text-emerald-800" : "text-rose-800"}`}
            >
              {totalProfit === null
                ? "คำนวณไม่ได้"
                : `${totalProfit >= 0 ? "+" : ""}${totalProfit.toLocaleString()} บาท`}
            </p>
            <p className="text-[10px] font-bold text-slate-500">
              Margin{" "}
              {totalProfitMargin === null
                ? "-"
                : `${totalProfitMargin.toFixed(2)}%`}
            </p>
          </div>
        </section>

        {(expenseWarning || usersMissingExpense > 0) && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-bold text-amber-900">
            {expenseWarning ||
              `ไม่พบข้อมูลลงเวลาสำหรับ ${usersMissingExpense} User; ระบบจะไม่คำนวณกำไรรวมเพื่อป้องกันการแสดงตัวเลขคลาดเคลื่อน`}
          </div>
        )}

        <ReportChartBuilder
          title="กราฟวิเคราะห์ยอดขายราย User และ SKU"
          rows={userSkuChartRows}
          dimensions={USER_SKU_CHART_DIMENSIONS}
          metrics={USER_SKU_CHART_METRICS}
          defaultDimension="user"
          defaultMetric="salesQty"
          defaultSeries="skuCode"
        />

        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 p-4">
            <h2 className="text-sm font-black">
              ยอดขายรายวัน / User เทียบ Target และคอมมิชชั่น
            </h2>
            <span className="text-xs text-slate-500">
              Target รายเดือนแสดงยอดต่อสาขาและยอดสะสมในช่วงที่เลือก ส่วน Target
              แผนและคอมมิชชั่นจะแสดงเมื่อปิดรอบ
            </span>
          </div>
          <div className="max-h-[55vh] overflow-auto">
            <table className="w-full min-w-[1100px] border-collapse text-xs">
              <thead className="sticky top-0 z-10 bg-slate-100 text-slate-700">
                <tr>
                  {[
                    "วันที่",
                    "พนักงาน",
                    "สาขา",
                    "จำนวนขาย",
                    "ยอดขาย (บาท)",
                    "Target รอบสาขา",
                    "ยอดสะสม Target (ช่วงที่เลือก)",
                    "ทำได้ (%)",
                    "Target แผน",
                    "ยอดสะสมแผน",
                    "คอมมิชชั่น (บาท)",
                    "รอบ Target / สถานะ",
                  ].map((label) => (
                    <th
                      key={label}
                      className="border-b border-r border-slate-200 p-2 text-left last:border-r-0"
                    >
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {userSummaries.flatMap((item) =>
                  item.dailySales.map((day: any) => (
                    <tr
                      key={`${item.userId}-${day.date}`}
                      className="odd:bg-white even:bg-slate-50"
                    >
                      <td className="border-b border-r border-slate-100 px-2 py-1.5 font-mono">
                        {day.date}
                      </td>
                      <td className="border-b border-r border-slate-100 px-2 py-1.5">
                        <span className="font-bold">{item.displayName}</span>
                        <span className="ml-1 text-[10px] text-slate-500">
                          {item.empId}
                        </span>
                      </td>
                      <td className="border-b border-r border-slate-100 px-2 py-1.5">
                        {day.storeName || item.storeName || "-"}
                      </td>
                      <td className="border-b border-r border-slate-100 px-2 py-1.5 text-right font-mono">
                        {Number(day.salesQty || 0).toLocaleString()}
                      </td>
                      <td className="border-b border-r border-slate-100 bg-emerald-50/40 px-2 py-1.5 text-right font-mono">
                        {Number(day.salesAmount || 0).toLocaleString()}
                      </td>
                      <td className="border-b border-r border-slate-100 px-2 py-1.5 text-right font-mono">
                        {day.targetQty === null
                          ? "-"
                          : Number(day.targetQty).toLocaleString()}
                      </td>
                      <td className="border-b border-r border-slate-100 px-2 py-1.5 text-right font-mono">
                        {formatSalesCount(day.creditedSales)}
                      </td>
                      <td
                        className={`border-b border-r border-slate-100 px-2 py-1.5 text-right font-mono ${day.achievementPercent === null ? "text-slate-400" : day.achievementPercent >= 100 ? "font-bold text-emerald-700" : "text-amber-700"}`}
                      >
                        {day.achievementPercent === null
                          ? "-"
                          : `${day.achievementPercent.toFixed(2)}%`}
                      </td>
                      <td className="border-b border-r border-slate-100 px-2 py-1.5 text-right font-mono">
                        {day.planTargetQty === null
                          ? "-"
                          : Number(day.planTargetQty).toLocaleString()}
                      </td>
                      <td className="border-b border-r border-slate-100 px-2 py-1.5 text-right font-mono">
                        {formatSalesCount(day.planCreditedSales)}
                      </td>
                      <td className="border-b border-r border-slate-100 px-2 py-1.5 text-right font-mono">
                        {day.commission === null
                          ? "-"
                          : Number(day.commission).toLocaleString()}
                      </td>
                      <td className="border-b border-slate-100 px-2 py-1.5">
                        {!item.expenseAvailable
                          ? "ไม่พบข้อมูลลงเวลา/คอมมิชชั่น"
                          : day.commission === null
                            ? "ไม่มีข้อมูลคอมมิชชั่นสำหรับวันนี้"
                            : day.targetQty === null
                              ? "ไม่มีข้อมูล Target"
                              : `${day.campaignName ? `${day.campaignName} · ` : ""}${day.targetPeriod === "MONTHLY" ? "รายเดือน · สะสมช่วงที่เลือก" : "รายวัน"}${day.planTargetQty !== null ? ` · ปิดรอบแผน ${Number(day.planTargetQty).toLocaleString()} ชิ้น` : ""} · ${day.achievementPercent >= 100 ? "ถึง Target" : "ยังไม่ถึง Target"}`}
                      </td>
                    </tr>
                  )),
                )}
                {!loading &&
                  userSummaries.every(
                    (item) => item.dailySales.length === 0,
                  ) && (
                    <tr>
                      <td
                        colSpan={12}
                        className="p-8 text-center font-medium text-slate-500"
                      >
                        ไม่พบยอดขายรายวันตามเงื่อนไขที่เลือก
                      </td>
                    </tr>
                  )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 p-4">
            <h2 className="text-sm font-black">
              สรุปยอดขายและค่าใช้จ่ายแยกตาม User / SKU
            </h2>
            <span className="text-xs font-bold text-slate-500">
              {loading
                ? "กำลังโหลดข้อมูล..."
                : `${filteredData.length} User · ${products.length} SKU`}
            </span>
          </div>
          <div className="max-h-[70vh] overflow-auto">
            <table className="w-full min-w-[1950px] border-collapse text-xs">
              <thead className="sticky top-0 z-10 bg-slate-100 text-slate-700">
                <tr>
                  <th className="border-b border-r border-slate-200 p-2 text-left">
                    วันที่
                  </th>
                  <th className="border-b border-r border-slate-200 p-2 text-left">
                    User
                  </th>
                  <th className="border-b border-r border-slate-200 p-2 text-left">
                    สาขา
                  </th>
                  <th className="border-b border-r border-slate-200 p-2 text-left">
                    สินค้า
                  </th>
                  <th className="border-b border-r border-slate-200 p-2 text-left">
                    SKU บริษัท
                  </th>
                  <th className="border-b border-r border-slate-200 p-2 text-right">
                    จำนวนขาย
                  </th>
                  <th className="border-b border-r border-slate-200 p-2 text-right">
                    นับเข้า Target
                  </th>
                  <th className="border-b border-r border-slate-200 bg-emerald-50 p-2 text-right">
                    ยอดขาย (บาท)
                  </th>
                  <th className="border-b border-r border-slate-200 p-2 text-right">
                    Target (ชิ้น)
                  </th>
                  <th className="border-b border-r border-slate-200 p-2 text-right">
                    ทำได้ (%)
                  </th>
                  <th className="border-b border-r border-slate-200 p-2 text-right">
                    ค่าแรง (บาท)
                  </th>
                  <th className="border-b border-r border-slate-200 p-2 text-right">
                    คอมมิชชั่น (บาท)
                  </th>
                  <th className="border-b border-r border-slate-200 bg-amber-50 p-2 text-right">
                    ค่าใช้จ่ายรวม
                  </th>
                  <th className="border-b border-r border-slate-200 bg-amber-50 p-2 text-right">
                    รายจ่าย/ยอดขาย
                  </th>
                  <th className="border-b border-r border-slate-200 p-2 text-right">
                    กำไร/ขาดทุน (บาท)
                  </th>
                  <th className="border-b border-slate-200 p-2 text-right">
                    กำไร/ขาดทุน (%)
                  </th>
                </tr>
              </thead>
              <tbody>
                {dailyPivotGroups.map((group) => (
                  <React.Fragment key={group.date}>
                    <tr className="bg-slate-200 font-black text-slate-800">
                      <td
                        colSpan={16}
                        className="border-b border-slate-300 p-2.5"
                      >
                        วันที่ {group.date}
                      </td>
                    </tr>
                    {group.users.map(({ item, day }: any) => (
                      <React.Fragment
                        key={`${group.date}-${item.userId || item.empId}`}
                      >
                        <tr className="bg-slate-100 font-bold text-slate-800">
                          <td className="border-b border-r border-slate-200 p-2"></td>
                          <td
                            colSpan={15}
                            className="border-b border-slate-200 p-2"
                          >
                            {item.displayName}{" "}
                            <span className="font-mono text-[10px] text-slate-500">
                              {item.empId}
                            </span>
                          </td>
                        </tr>
                        {day.stores.map((store: any) => (
                          <React.Fragment
                            key={`${group.date}-${item.userId}-${store.storeCode || store.storeName}`}
                          >
                            <tr className="bg-sky-50 font-semibold text-slate-700">
                              <td className="border-b border-r border-slate-100 p-2"></td>
                              <td className="border-b border-r border-slate-100 p-2"></td>
                              <td
                                colSpan={13}
                                className="border-b border-slate-100 p-2"
                              >
                                {store.storeName || "ไม่ระบุสาขา"}
                              </td>
                            </tr>
                            {store.productLines.map(
                              ({ product, quantity, creditedQty, amount }: any) => (
                                <tr
                                  key={`${group.date}-${item.userId}-${store.storeCode}-${getProductKey(product)}`}
                                  className="odd:bg-white even:bg-slate-50"
                                >
                                  <td className="border-b border-r border-slate-100 px-2 py-1.5"></td>
                                  <td className="border-b border-r border-slate-100 px-2 py-1.5"></td>
                                  <td className="border-b border-r border-slate-100 px-2 py-1.5">
                                    {store.storeName}
                                  </td>
                                  <td className="border-b border-r border-slate-100 px-2 py-1.5">
                                    {product.name}
                                  </td>
                                  <td className="border-b border-r border-slate-100 px-2 py-1.5 font-mono text-[10px]">
                                    {getProductKey(product)}
                                  </td>
                                  <td className="border-b border-r border-slate-100 px-2 py-1.5 text-right font-mono">
                                    {quantity.toLocaleString()}
                                  </td>
                                  <td className="border-b border-r border-slate-100 px-2 py-1.5 text-right font-mono text-amber-700">
                                    {Number(creditedQty || 0).toLocaleString()}
                                  </td>
                                  <td className="border-b border-r border-slate-100 bg-emerald-50/40 px-2 py-1.5 text-right font-mono">
                                    {amount.toLocaleString()}
                                  </td>
                                  <td
                                    colSpan={8}
                                    className="border-b border-slate-100 px-2 py-1.5 text-center text-slate-300"
                                  >
                                    -
                                  </td>
                                </tr>
                              ),
                            )}
                          </React.Fragment>
                        ))}
                        <tr className="bg-cyan-50 font-black">
                          <td className="border-b border-r border-slate-200 p-2"></td>
                          <td className="border-b border-r border-slate-200 p-2">
                            รวม User (รายวัน)
                          </td>
                          <td className="border-b border-r border-slate-200 p-2"></td>
                          <td className="border-b border-r border-slate-200 p-2">
                            รวมทุกสาขา/สินค้า
                          </td>
                          <td className="border-b border-r border-slate-200 p-2"></td>
                          <td className="border-b border-r border-slate-200 p-2 text-right font-mono">
                            {Number(day.salesQty || 0).toLocaleString()}
                          </td>
                          <td className="border-b border-r border-slate-200 bg-emerald-100 p-2 text-right font-mono">
                            {Number(day.salesAmount || 0).toLocaleString()}
                          </td>
                          <td className="border-b border-r border-slate-200 p-2 text-right font-mono">
                            {day.targetQty === null
                              ? "-"
                              : Number(day.targetQty).toLocaleString()}
                          </td>
                          <td className="border-b border-r border-slate-200 p-2 text-right font-mono">
                            {day.achievementPercent === null
                              ? "-"
                              : `${Number(day.achievementPercent).toFixed(2)}%`}
                          </td>
                          <td className="border-b border-r border-slate-200 p-2 text-right font-mono">
                            {day.baseWage === null
                              ? "-"
                              : day.baseWage.toLocaleString()}
                          </td>
                          <td className="border-b border-r border-slate-200 p-2 text-right font-mono">
                            {day.commission === null
                              ? "-"
                              : day.commission.toLocaleString()}
                          </td>
                          <td className="border-b border-r border-slate-200 bg-amber-100 p-2 text-right font-mono">
                            {day.totalExpense === null
                              ? "-"
                              : day.totalExpense.toLocaleString()}
                          </td>
                          <td className="border-b border-r border-slate-200 bg-amber-50 p-2 text-right font-mono">
                            {day.expensePercent === null
                              ? "-"
                              : `${day.expensePercent.toFixed(2)}%`}
                          </td>
                          <td
                            className={`border-b border-r border-slate-200 p-2 text-right font-mono ${day.netProfit === null ? "text-slate-400" : day.netProfit >= 0 ? "text-emerald-700" : "text-rose-700"}`}
                          >
                            {day.netProfit === null
                              ? "-"
                              : `${day.netProfit >= 0 ? "+" : ""}${day.netProfit.toLocaleString()}`}
                          </td>
                          <td className="border-b border-slate-200 p-2 text-right font-mono">
                            {day.profitMargin === null
                              ? "-"
                              : `${day.profitMargin.toFixed(2)}%`}
                          </td>
                        </tr>
                      </React.Fragment>
                    ))}
                    <tr className="bg-cyan-100 font-black">
                      <td className="border-b border-r border-slate-200 p-2"></td>
                      <td className="border-b border-r border-slate-200 p-2">
                        รวมรายวัน
                      </td>
                      <td className="border-b border-r border-slate-200 p-2"></td>
                      <td className="border-b border-r border-slate-200 p-2">
                        รวมทุก User
                      </td>
                      <td className="border-b border-r border-slate-200 p-2"></td>
                      <td className="border-b border-r border-slate-200 p-2 text-right font-mono">
                        {group.salesQty.toLocaleString()}
                      </td>
                      <td className="border-b border-r border-slate-200 bg-emerald-100 p-2 text-right font-mono">
                        {group.salesAmount.toLocaleString()}
                      </td>
                      <td className="border-b border-r border-slate-200 p-2 text-right font-mono">
                        {group.hasTarget
                          ? group.targetQty.toLocaleString()
                          : "-"}
                      </td>
                      <td className="border-b border-r border-slate-200 p-2 text-right font-mono">
                        {group.achievementPercent === null
                          ? "-"
                          : `${group.achievementPercent.toFixed(2)}%`}
                      </td>
                      <td className="border-b border-r border-slate-200 p-2 text-right font-mono">
                        {group.expensesAvailable
                          ? group.baseWage.toLocaleString()
                          : "-"}
                      </td>
                      <td className="border-b border-r border-slate-200 p-2 text-right font-mono">
                        {group.expensesAvailable
                          ? group.commission.toLocaleString()
                          : "-"}
                      </td>
                      <td className="border-b border-r border-slate-200 bg-amber-100 p-2 text-right font-mono">
                        {group.totalExpense === null
                          ? "-"
                          : group.totalExpense.toLocaleString()}
                      </td>
                      <td className="border-b border-r border-slate-200 bg-amber-50 p-2 text-right font-mono">
                        {group.expensePercent === null
                          ? "-"
                          : `${group.expensePercent.toFixed(2)}%`}
                      </td>
                      <td
                        className={`border-b border-r border-slate-200 p-2 text-right font-mono ${group.netProfit === null ? "text-slate-400" : group.netProfit >= 0 ? "text-emerald-700" : "text-rose-700"}`}
                      >
                        {group.netProfit === null
                          ? "-"
                          : `${group.netProfit >= 0 ? "+" : ""}${group.netProfit.toLocaleString()}`}
                      </td>
                      <td className="border-b border-slate-200 p-2 text-right font-mono">
                        {group.profitMargin === null
                          ? "-"
                          : `${group.profitMargin.toFixed(2)}%`}
                      </td>
                    </tr>
                  </React.Fragment>
                ))}
                {userSummaries.map((item) => (
                  <tr
                    key={`period-${item.userId || item.empId}`}
                    className="bg-amber-50 font-black"
                  >
                    <td className="border-b border-r border-slate-200 p-2">
                      {startDate} ถึง {endDate}
                    </td>
                    <td className="border-b border-r border-slate-200 p-2">
                      รวม User (ช่วงวันที่): {item.displayName}
                    </td>
                    <td className="border-b border-r border-slate-200 p-2">
                      {item.storeName || "ไม่ระบุสาขา"}
                    </td>
                    <td className="border-b border-r border-slate-200 p-2">
                      รวมทุกสินค้า
                    </td>
                    <td className="border-b border-r border-slate-200 p-2"></td>
                    <td className="border-b border-r border-slate-200 p-2 text-right">
                      -
                    </td>
                    <td className="border-b border-r border-slate-200 p-2 text-right">
                      -
                    </td>
                    <td className="border-b border-r border-slate-200 p-2 text-right font-mono">
                      {Number(item.totalSalesQty || 0).toLocaleString()}
                    </td>
                    <td className="border-b border-r border-slate-200 bg-emerald-100 p-2 text-right font-mono">
                      {Number(item.totalSalesAmount || 0).toLocaleString()}
                    </td>
                    <td className="border-b border-r border-slate-200 p-2 text-right font-mono">
                      {item.expenseAvailable
                        ? item.baseWage.toLocaleString()
                        : "-"}
                    </td>
                    <td className="border-b border-r border-slate-200 p-2 text-right font-mono">
                      {item.expenseAvailable
                        ? item.commission.toLocaleString()
                        : "-"}
                    </td>
                    <td className="border-b border-r border-slate-200 bg-amber-100 p-2 text-right font-mono">
                      {item.expenseAvailable
                        ? item.totalExpense.toLocaleString()
                        : "-"}
                    </td>
                    <td className="border-b border-r border-slate-200 bg-amber-100 p-2 text-right font-mono">
                      {item.expensePercent === null
                        ? "-"
                        : `${item.expensePercent.toFixed(2)}%`}
                    </td>
                    <td
                      className={`border-b border-r border-slate-200 p-2 text-right font-mono ${item.netProfit === null ? "text-slate-400" : item.netProfit >= 0 ? "text-emerald-700" : "text-rose-700"}`}
                    >
                      {item.netProfit === null
                        ? "-"
                        : `${item.netProfit >= 0 ? "+" : ""}${item.netProfit.toLocaleString()}`}
                    </td>
                    <td
                      className={`border-b border-slate-200 p-2 text-right font-mono ${item.profitMargin === null ? "text-slate-400" : item.profitMargin >= 0 ? "text-emerald-700" : "text-rose-700"}`}
                    >
                      {item.profitMargin === null
                        ? "-"
                        : `${item.profitMargin.toFixed(2)}%`}
                    </td>
                  </tr>
                ))}
                {!loading && userSummaries.length === 0 && (
                  <tr>
                    <td
                      colSpan={15}
                      className="p-8 text-center font-medium text-slate-500"
                    >
                      ไม่พบยอดขายตามเงื่อนไขที่เลือก
                    </td>
                  </tr>
                )}
              </tbody>
              {userSummaries.length > 0 && (
                <tfoot className="sticky bottom-0 bg-slate-100 font-black">
                  <tr>
                    <td className="border-t border-r border-slate-300 p-2">
                      Grand Total
                    </td>
                    <td className="border-t border-r border-slate-300 p-2"></td>
                    <td className="border-t border-r border-slate-300 p-2"></td>
                    <td className="border-t border-r border-slate-300 p-2"></td>
                    <td className="border-t border-r border-slate-300 p-2"></td>
                    <td className="border-t border-r border-slate-300 p-2"></td>
                    <td className="border-t border-r border-slate-300 p-2"></td>
                    <td className="border-t border-r border-slate-300 p-2 text-right font-mono">
                      {totalSalesQty.toLocaleString()}
                    </td>
                    <td className="border-t border-r border-slate-300 bg-emerald-100 p-2 text-right font-mono">
                      {totalSalesAmount.toLocaleString()}
                    </td>
                    <td className="border-t border-r border-slate-300 p-2 text-right font-mono">
                      {usersMissingExpense === 0
                        ? totalBaseWage.toLocaleString()
                        : "-"}
                    </td>
                    <td className="border-t border-r border-slate-300 p-2 text-right font-mono">
                      {usersMissingExpense === 0
                        ? totalCommission.toLocaleString()
                        : "-"}
                    </td>
                    <td className="border-t border-r border-slate-300 bg-amber-100 p-2 text-right font-mono">
                      {usersMissingExpense === 0
                        ? totalExpense.toLocaleString()
                        : "-"}
                    </td>
                    <td className="border-t border-r border-slate-300 bg-amber-100 p-2 text-right font-mono">
                      {totalExpensePercent === null || usersMissingExpense > 0
                        ? "-"
                        : `${totalExpensePercent.toFixed(2)}%`}
                    </td>
                    <td
                      className={`border-t border-r border-slate-300 p-2 text-right font-mono ${totalProfit === null ? "text-slate-500" : totalProfit >= 0 ? "text-emerald-700" : "text-rose-700"}`}
                    >
                      {totalProfit === null
                        ? "-"
                        : `${totalProfit >= 0 ? "+" : ""}${totalProfit.toLocaleString()}`}
                    </td>
                    <td className="border-t border-slate-300 p-2 text-right font-mono">
                      {totalProfitMargin === null
                        ? "-"
                        : `${totalProfitMargin.toFixed(2)}%`}
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
          <p className="border-t border-slate-100 px-4 py-2 text-[10px] text-slate-500">
            ค่าแรงและคอมมิชชั่นแสดงในแถวสรุปรายวันและสรุป User เท่านั้น
            ไม่แสดงซ้ำในรายละเอียดสินค้า
          </p>
        </section>
      </div>
      <style jsx global>{`
        @media print {
          @page {
            size: A4 landscape;
            margin: 6mm;
          }
          .no-print {
            display: none !important;
          }
          body {
            background: white !important;
            font-size: 8px !important;
          }
          main {
            min-height: 0 !important;
            padding: 0 !important;
          }
          section {
            break-inside: avoid;
          }
          table {
            font-size: 7px !important;
          }
          th,
          td {
            padding: 3px !important;
          }
        }
      `}</style>
    </main>
  );
}
