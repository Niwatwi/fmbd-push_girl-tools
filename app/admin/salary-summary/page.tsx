"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import ExcelJS from "exceljs";
import {
  Wallet,
  Coins,
  Download,
  Printer,
  RefreshCw,
  Search,
  Filter,
  DollarSign,
  UserCheck,
  Building2,
  Calendar,
  TrendingUp,
  Award,
  ArrowLeft,
} from "lucide-react";
import Swal from "sweetalert2";
import {
  getAdminSalarySummaryReportAction,
  getAdminUserSkuSalesReportAction,
} from "@/app/dashboard/actions";
import {
  getMostRecentCompletedLegacyPgCycle,
  getSalaryPeriodForMonth,
} from "@/utils/salary-period";
import { calculatePayrollAccountingAmounts } from "@/utils/payroll-accounting";
import {
  getApprovedPayrollKpiReportAction,
  getPayrollSummaryAdjustmentsAction,
  savePayrollSummaryAdjustmentsAction,
} from "./actions";

type PayrollAdjustment = { otherExpenses: string; note: string };
type AccountingPrintKind = "WAGE" | "COMMISSION" | "KPI";

const COMPANY_BRANDING = {
  nameThai: "บริษัท ริเวอร์โปร อินเตอร์เทรด จำกัด",
  nameEnglish: "Riverpro Intertrade Co., Ltd.",
  address:
    "1011 อาคารศุภาลัย แกรนด์ ทาวเวอร์ ห้องเลขที่ 501 ชั้นที่ 5 ถนนพระราม 3\nแขวงช่องนนทรี เขตยานนาวา กรุงเทพฯ 10120",
  headOffice: "สำนักงานใหญ่ : 0105563060038",
  contact: "โทร. 02-1054959 โทรสาร 02-0266440",
  watermark: "RIVERPRO INTERTRADE",
};

function createWatermarkBase64() {
  const canvas = document.createElement("canvas");
  canvas.width = 1500;
  canvas.height = 850;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("สร้างลายน้ำสำหรับ Export ไม่สำเร็จ");

  context.translate(canvas.width / 2, canvas.height / 2);
  context.rotate(-Math.PI / 7);
  context.fillStyle = "rgba(100, 116, 139, 0.075)";
  context.font = "bold 88px Arial";
  context.textAlign = "center";
  context.fillText(COMPANY_BRANDING.watermark, 0, 0);
  return canvas.toDataURL("image/png").split(",")[1];
}

function getPrintOutDate() {
  return new Intl.DateTimeFormat("th-TH", {
    timeZone: "Asia/Bangkok",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date());
}

async function exportBrandedWorkbook({
  sheetName,
  title,
  period,
  headers,
  rows,
  fileName,
}: {
  sheetName: string;
  title: string;
  period: string;
  headers: string[];
  rows: Array<Array<string | number>>;
  fileName: string;
}) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = COMPANY_BRANDING.nameEnglish;
  workbook.created = new Date();
  const worksheet = workbook.addWorksheet(sheetName);
  worksheet.views = [{ state: "frozen", ySplit: 8, showGridLines: false }];
  worksheet.columns = headers.map((header) => ({
    width: Math.min(34, Math.max(12, header.length + 3)),
  }));
  worksheet.pageSetup = {
    orientation: "landscape",
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    margins: { left: 0.25, right: 0.25, top: 0.4, bottom: 0.4, header: 0.2, footer: 0.2 },
  };
  worksheet.headerFooter.oddFooter =
    `&L${COMPANY_BRANDING.nameEnglish}&RPage &P of &N`;

  const printDateColumn = Math.max(8, headers.length - 3);
  worksheet.mergeCells(1, 3, 1, printDateColumn - 1);
  worksheet.mergeCells(1, printDateColumn, 1, headers.length);
  worksheet.mergeCells(2, 3, 2, headers.length);
  worksheet.mergeCells(3, 3, 3, headers.length);
  worksheet.getCell("C1").value = COMPANY_BRANDING.nameThai;
  worksheet.getCell(1, printDateColumn).value =
    `Print Out: ${getPrintOutDate()}`;
  worksheet.getCell("C2").value = COMPANY_BRANDING.nameEnglish;
  worksheet.getCell("C3").value = [
    COMPANY_BRANDING.headOffice,
    COMPANY_BRANDING.address,
    COMPANY_BRANDING.contact,
  ].join("\n");
  worksheet.getCell("C1").font = { bold: true, size: 15, color: { argb: "17365D" } };
  worksheet.getCell(1, printDateColumn).font = {
    size: 9,
    color: { argb: "475569" },
  };
  worksheet.getCell(1, printDateColumn).alignment = {
    horizontal: "right",
    vertical: "middle",
  };
  worksheet.getCell("C2").font = { bold: true, size: 11, color: { argb: "334155" } };
  worksheet.getCell("C3").font = { size: 9, color: { argb: "475569" } };
  worksheet.getCell("C3").alignment = { vertical: "middle", wrapText: true };
  worksheet.getRow(1).height = 25;
  worksheet.getRow(2).height = 20;
  worksheet.getRow(3).height = 60;

  worksheet.mergeCells(5, 1, 5, headers.length);
  worksheet.mergeCells(6, 1, 6, headers.length);
  worksheet.getCell("A5").value = title;
  worksheet.getCell("A6").value = period;
  worksheet.getCell("A5").font = { bold: true, size: 14, color: { argb: "0F172A" } };
  worksheet.getCell("A5").alignment = { horizontal: "center" };
  worksheet.getCell("A6").font = { size: 10, color: { argb: "475569" } };
  worksheet.getCell("A6").alignment = { horizontal: "center" };

  const headerRow = worksheet.getRow(8);
  headers.forEach((header, index) => {
    headerRow.getCell(index + 1).value = header;
  });
  headerRow.height = 28;
  headerRow.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 9 };
  headerRow.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF131B6C" },
  };
  headerRow.alignment = { vertical: "middle", horizontal: "center", wrapText: true };

  rows.forEach((row) => {
    const worksheetRow = worksheet.addRow(row);
    worksheetRow.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FFEAF4FF" },
    };
    worksheetRow.eachCell((cell) => {
      cell.border = {
        top: { style: "thin", color: { argb: "CBD5E1" } },
        left: { style: "thin", color: { argb: "CBD5E1" } },
        bottom: { style: "thin", color: { argb: "CBD5E1" } },
        right: { style: "thin", color: { argb: "CBD5E1" } },
      };
      if (typeof cell.value === "number") {
        cell.alignment = { horizontal: "right", vertical: "middle" };
        cell.numFmt = "#,##0.##;[Red]-#,##0.##;-";
      } else {
        cell.alignment = { vertical: "middle", wrapText: true };
      }
    });
  });
  worksheet.autoFilter = {
    from: { row: 8, column: 1 },
    to: { row: Math.max(8, 8 + rows.length), column: headers.length },
  };

  const logoResponse = await fetch("/rvp.png");
  if (!logoResponse.ok) throw new Error("โหลดโลโก้บริษัทสำหรับ Export ไม่สำเร็จ");
  const logoBytes = new Uint8Array(await logoResponse.arrayBuffer());
  let logoBinary = "";
  logoBytes.forEach((byte) => {
    logoBinary += String.fromCharCode(byte);
  });
  const logoId = workbook.addImage({
    base64: btoa(logoBinary),
    extension: "png",
  });
  worksheet.addImage(logoId, {
    tl: { col: 0, row: 0 },
    ext: { width: 105, height: 72 },
  });

  const watermarkId = workbook.addImage({
    base64: createWatermarkBase64(),
    extension: "png",
  });
  worksheet.addImage(watermarkId, {
    tl: { col: 2, row: 8 },
    ext: { width: 930, height: Math.max(480, Math.min(1500, rows.length * 22)) },
  });

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function addBaWorksheet(
  workbook: ExcelJS.Workbook,
  options: {
    name: string;
    title: string;
    period: string;
    headers: string[];
    widths?: number[];
  },
) {
  const worksheet = workbook.addWorksheet(options.name);
  worksheet.columns = options.headers.map((header, index) => ({
    width: options.widths?.[index] || Math.min(34, Math.max(12, header.length + 3)),
  }));
  worksheet.mergeCells(1, 1, 1, options.headers.length);
  worksheet.mergeCells(2, 1, 2, options.headers.length);
  worksheet.getCell("A1").value = options.title;
  worksheet.getCell("A2").value = options.period;
  worksheet.getCell("A1").font = { bold: true, size: 15, color: { argb: "17365D" } };
  worksheet.getCell("A2").font = { size: 10, color: { argb: "475569" } };
  worksheet.getCell("A1").alignment = { horizontal: "center" };
  worksheet.getCell("A2").alignment = { horizontal: "center" };
  const headerRow = worksheet.getRow(4);
  options.headers.forEach((header, index) => {
    headerRow.getCell(index + 1).value = header;
  });
  headerRow.height = 30;
  headerRow.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 9 };
  headerRow.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF131B6C" },
  };
  headerRow.alignment = {
    horizontal: "center",
    vertical: "middle",
    wrapText: true,
  };
  worksheet.views = [{ state: "frozen", ySplit: 4, showGridLines: false }];
  worksheet.pageSetup = {
    orientation: "landscape",
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    margins: {
      left: 0.25,
      right: 0.25,
      top: 0.4,
      bottom: 0.4,
      header: 0.2,
      footer: 0.2,
    },
  };
  return worksheet;
}

function styleBaDataRow(row: ExcelJS.Row) {
  row.eachCell((cell) => {
    cell.border = {
      top: { style: "thin", color: { argb: "CBD5E1" } },
      left: { style: "thin", color: { argb: "CBD5E1" } },
      bottom: { style: "thin", color: { argb: "CBD5E1" } },
      right: { style: "thin", color: { argb: "CBD5E1" } },
    };
    cell.alignment = {
      vertical: "middle",
      horizontal: typeof cell.value === "number" ? "right" : "left",
      wrapText: true,
    };
    if (typeof cell.value === "number") {
      cell.numFmt = "#,##0.##;[Red]-#,##0.##;-";
    }
  });
}

function getEmployeeKey(item: any) {
  return String(
    item.employeeCode ||
      item.empId ||
      item.employeeId ||
      item.username ||
      item.userId ||
      "",
  ).trim();
}

function getCurrentMonth() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" })
    .format(new Date())
    .slice(0, 7);
}

export default function AdminSalarySummaryPage() {
  const [dataList, setDataList] = useState<any[]>([]);
  const [filteredData, setFilteredData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedMonth, setSelectedMonth] = useState(getCurrentMonth);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState("ALL");
  const [payrollPeriodMode, setPayrollPeriodMode] = useState<
    "DAILY" | "MONTHLY"
  >("MONTHLY");
  const [payrollCycleFilter, setPayrollCycleFilter] = useState<
    "ALL" | "STANDARD" | "LEGACY_PG_3_DAY"
  >("STANDARD");
  const [adjustments, setAdjustments] = useState<
    Record<string, PayrollAdjustment>
  >({});
  const [savingAdjustments, setSavingAdjustments] = useState(false);
  const [adjustmentLoadError, setAdjustmentLoadError] = useState("");
  const [printKind, setPrintKind] = useState<AccountingPrintKind | null>(null);
  const [printOutDate, setPrintOutDate] = useState("");
  const [kpiReportRows, setKpiReportRows] = useState<any[]>([]);
  const [loadingKpiReport, setLoadingKpiReport] = useState(false);

  // Filter States
  const [startDate, setStartDate] = useState<string>(
    () => getSalaryPeriodForMonth(getCurrentMonth()).payrollStartDate,
  );
  const [endDate, setEndDate] = useState<string>(
    () => getSalaryPeriodForMonth(getCurrentMonth()).payrollEndDate,
  );
  const [searchKeyword, setSearchKeyword] = useState<string>("");

  const handlePayrollPeriodModeChange = (mode: "DAILY" | "MONTHLY") => {
    if (mode === "MONTHLY" && payrollCycleFilter === "LEGACY_PG_3_DAY") {
      return;
    }
    setPayrollPeriodMode(mode);
    if (mode === "MONTHLY" && selectedMonth) {
      const period = getSalaryPeriodForMonth(selectedMonth);
      setStartDate(period.payrollStartDate);
      setEndDate(period.payrollEndDate);
    }
  };

  const handlePayrollCycleFilterChange = (
    cycle: "ALL" | "STANDARD" | "LEGACY_PG_3_DAY",
  ) => {
    setPayrollCycleFilter(cycle);
    setSelectedEmployeeId("ALL");
    if (cycle === "LEGACY_PG_3_DAY") {
      const period = getMostRecentCompletedLegacyPgCycle();
      setPayrollPeriodMode("DAILY");
      setStartDate(period.startDate);
      setEndDate(period.endDate);
    } else if (cycle === "STANDARD" && selectedMonth) {
      setPayrollPeriodMode("MONTHLY");
      const period = getSalaryPeriodForMonth(selectedMonth);
      setStartDate(period.payrollStartDate);
      setEndDate(period.payrollEndDate);
    }
  };

  const handleSelectedMonthChange = (month: string) => {
    setSelectedMonth(month);
    if (month) {
      const period = getSalaryPeriodForMonth(month);
      setStartDate(period.payrollStartDate);
      setEndDate(period.payrollEndDate);
    }
  };

  const loadData = async () => {
    setLoading(true);
    try {
      const payrollPeriod =
        payrollPeriodMode === "MONTHLY" && selectedMonth
          ? getSalaryPeriodForMonth(selectedMonth)
          : null;
      const [res, adjustmentRes] = await Promise.all([
        getAdminSalarySummaryReportAction({
          startDate,
          endDate,
          includeKpi: Boolean(payrollPeriod),
          commissionStartDate: payrollPeriod?.commissionStartDate,
          commissionEndDate: payrollPeriod?.commissionEndDate,
          kpiPeriodMonth: payrollPeriod?.kpiPeriodMonth,
        }),
        getPayrollSummaryAdjustmentsAction(startDate, endDate),
      ]);
      if (!res.success) {
        throw new Error(res.message || "ไม่สามารถโหลดข้อมูลสรุปเงินเดือนได้");
      }
      setDataList(res.data);
      setFilteredData(res.data);
      if (adjustmentRes.success) {
        setAdjustmentLoadError("");
        setAdjustments(
          Object.fromEntries(
            adjustmentRes.data.map((item) => [
              String(item.employee_id).trim().toLowerCase(),
              {
                otherExpenses: String(item.other_expenses || 0),
                note: String(item.note || ""),
              },
            ]),
          ),
        );
      } else {
        setAdjustments({});
        setAdjustmentLoadError(adjustmentRes.message);
      }
    } catch (error) {
      console.error("Salary summary load error:", error);
      setDataList([]);
      setFilteredData([]);
      Swal.fire(
        "โหลดข้อมูลไม่สำเร็จ",
        error instanceof Error
          ? error.message
          : "กรุณาเข้าสู่ระบบใหม่ด้วยบัญชีผู้ดูแลระบบ",
        "error",
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [startDate, endDate, payrollPeriodMode]);

  useEffect(() => {
    const clearPrintKind = () => setPrintKind(null);
    window.addEventListener("afterprint", clearPrintKind);
    return () => window.removeEventListener("afterprint", clearPrintKind);
  }, []);

  // Keyword Search
  useEffect(() => {
    const kw = searchKeyword.toLowerCase();
    const filtered = dataList.filter((item) => {
      const matchesEmployee =
        selectedEmployeeId === "ALL" ||
        String(item.userId) === selectedEmployeeId;
      const matchesPayrollCycle =
        payrollCycleFilter === "ALL" ||
        (item.payrollCycle || "STANDARD") === payrollCycleFilter;
      const matchesSearch =
        !kw ||
        [
          item.displayName,
          item.empId,
          item.employeeId,
          item.employeeCode,
          item.username,
          item.userId,
          item.storeName,
        ].some((value) =>
          String(value ?? "")
            .toLowerCase()
            .includes(kw),
        );
      return matchesEmployee && matchesPayrollCycle && matchesSearch;
    });
    setFilteredData(filtered);
  }, [searchKeyword, selectedEmployeeId, payrollCycleFilter, dataList]);

  const employeeOptions = Array.from(
    new Map(
      dataList
        .filter(
          (item) =>
            payrollCycleFilter === "ALL" ||
            (item.payrollCycle || "STANDARD") === payrollCycleFilter,
        )
        .map((item) => [String(item.userId), item]),
    ).values(),
  );

  const getAdjustment = (item: any): PayrollAdjustment =>
    adjustments[getEmployeeKey(item).toLowerCase()] || {
      otherExpenses: "0",
      note: "",
    };

  const accountingRows = filteredData.map((item) => {
    const adjustment = getAdjustment(item);
    const amounts = calculatePayrollAccountingAmounts({
      wages: Number(item.totalDailyWage || 0),
      kpi: Number(item.totalKpiAmount || 0),
      commission: Number(item.totalCommission || 0),
      otherExpenses: Number(adjustment.otherExpenses || 0),
    });
    return { ...item, adjustment, ...amounts };
  });

  const updateAdjustment = (item: any, update: Partial<PayrollAdjustment>) => {
    const key = getEmployeeKey(item).toLowerCase();
    setAdjustments((current) => ({
      ...current,
      [key]: { ...getAdjustment(item), ...update },
    }));
  };

  const saveAdjustments = async () => {
    setSavingAdjustments(true);
    const result = await savePayrollSummaryAdjustmentsAction(
      startDate,
      endDate,
      dataList
        .map((item) => ({
          employeeId: getEmployeeKey(item),
          otherExpenses: Number(getAdjustment(item).otherExpenses || 0),
          note: getAdjustment(item).note,
        }))
        .filter((item) => item.employeeId),
    );
    if (!result.success) {
      Swal.fire("บันทึกไม่สำเร็จ", result.message, "error");
    } else {
      setAdjustmentLoadError("");
      Swal.fire({
        title: "บันทึกข้อมูลแล้ว",
        icon: "success",
        timer: 1000,
        showConfirmButton: false,
      });
    }
    setSavingAdjustments(false);
  };

  const getSelectedKpiEmployee = () =>
    selectedEmployeeId === "ALL"
      ? ""
      : getEmployeeKey(
          dataList.find((item) => String(item.userId) === selectedEmployeeId),
        );

  const fetchKpiReportRows = async () => {
    setLoadingKpiReport(true);
    const result = await getApprovedPayrollKpiReportAction(
      selectedMonth,
      getSelectedKpiEmployee(),
    );
    setLoadingKpiReport(false);
    if (!result.success) {
      Swal.fire("โหลด KPI ไม่สำเร็จ", result.message, "error");
      return null;
    }
    setKpiReportRows(result.data);
    return result.data;
  };

  const exportKpiReport = async () => {
    const rows = await fetchKpiReportRows();
    if (!rows) return;
    if (rows.length === 0) {
      Swal.fire("ไม่มีข้อมูล", "ไม่พบ KPI ที่อนุมัติในตัวกรองนี้", "info");
      return;
    }
    try {
      await exportBrandedWorkbook({
        sheetName: "KPI",
        title: "สรุปคะแนนและเงินค่า KPI ที่อนุมัติแล้ว",
        period: `รอบ KPI ${selectedMonth}`,
        headers: [
          "รอบ KPI",
          "แหล่งข้อมูล",
          "รหัสพนักงาน",
          "Username",
          "ชื่อพนักงาน",
          "ประเภท KPI",
          "คะแนน (%)",
          "จำนวนเงิน (บาท)",
          "สาขา",
          "หมายเหตุ",
          "เกณฑ์ประเมิน",
        ],
        rows: rows.map((item) => [
          String(item.periodMonth || ""),
          String(item.source || ""),
          String(item.employeeId || ""),
          String(item.username || ""),
          String(item.employeeName || ""),
          String(item.assessmentType || ""),
          Number(item.scorePercent || 0),
          Number(item.amount || 0),
          String(item.storeName || ""),
          String(item.note || ""),
          item.criteria ? JSON.stringify(item.criteria) : "",
        ]),
        fileName: `PG_KPI_${selectedMonth}_${selectedEmployeeId === "ALL" ? "ALL" : selectedEmployeeId}.xlsx`,
      });
    } catch (error) {
      console.error("Payroll KPI export failed:", error);
      Swal.fire(
        "Export ไม่สำเร็จ",
        error instanceof Error ? error.message : "ไม่สามารถส่งออกไฟล์ KPI ได้",
        "error",
      );
    }
  };

  const startBrandedPrint = (kind: AccountingPrintKind) => {
    setPrintKind(kind);
    setPrintOutDate(getPrintOutDate());
    let hasStartedPrint = false;
    const openPrintDialog = () => {
      if (hasStartedPrint) return;
      hasStartedPrint = true;
      window.setTimeout(() => window.print(), 150);
    };
    const showLogoError = () => {
      setPrintKind(null);
      Swal.fire(
        "โหลดโลโก้ไม่สำเร็จ",
        "ไม่สามารถโหลดโลโก้บริษัทสำหรับเอกสารพิมพ์ได้",
        "error",
      );
    };
    const logo = new Image();
    logo.onload = openPrintDialog;
    logo.onerror = showLogoError;
    logo.src = "/rvp.png";
    if (logo.complete) {
      if (logo.naturalWidth > 0) {
        openPrintDialog();
      } else {
        showLogoError();
      }
    }
  };

  const printKpiReport = async () => {
    const rows = await fetchKpiReportRows();
    if (!rows) return;
    if (rows.length === 0) {
      Swal.fire("ไม่มีข้อมูล", "ไม่พบ KPI ที่อนุมัติในตัวกรองนี้", "info");
      return;
    }
    startBrandedPrint("KPI");
  };

  // ตัวเลขสรุปรวมทั้งหมด
  const totalStaffCount = filteredData.length;
  const totalWagesSum = filteredData.reduce(
    (sum, item) => sum + item.totalDailyWage,
    0,
  );
  const totalCommissionSum = filteredData.reduce(
    (sum, item) => sum + item.totalCommission,
    0,
  );
  const totalKpiSum = filteredData.reduce(
    (sum, item) => sum + (item.totalKpiAmount || 0),
    0,
  );
  const totalNetPayableSum = accountingRows.reduce(
    (sum, item) => sum + item.netPayable,
    0,
  );

  const exportToExcel = async () => {
    if (filteredData.length === 0) return;

    const headers = [
      "ลำดับ",
      "รหัสพนักงาน",
      "ชื่อ-นามสกุล PG",
      "จุดปฏิบัติงาน/สาขา",
      "จำนวนวันทำงาน (วัน)",
      "อัตราค่าแรง/วัน หรือเงินเดือน (บาท)",
      "รวมค่าแรงและเงินเดือน (บาท)",
      "ยอดขายสะสม (แพ็ค)",
      "ค่าคอมมิชชั่น/Incentive (บาท)",
      "KPI BA (บาท)",
      "ค่าใช้จ่ายอื่นๆ (บาท)",
      "หัก ณ ที่จ่าย 3% (บาท)",
      "ยอดจ่ายสุทธิ (บาท)",
      "หมายเหตุ",
    ];

    try {
      await exportBrandedWorkbook({
        sheetName: "Salary Summary",
        title: "สรุปรายได้และเงินเดือนพนักงาน PG",
        period: `งวดค่าใช้จ่าย ${startDate} ถึง ${endDate}`,
        headers,
        rows: accountingRows.map((item, idx) => [
          idx + 1,
          getEmployeeKey(item),
          String(item.displayName || ""),
          String(item.storeName || ""),
          Number(item.workDaysCount || 0),
          Number(item.baseSalaryRate || 0),
          Number(item.totalDailyWage || 0),
          Number(item.totalPacks || 0),
          Number(item.totalCommission || 0),
          Number(item.totalKpiAmount || 0),
          Number(item.adjustment.otherExpenses || 0),
          Number(item.withholdingTax || 0),
          Number(item.netPayable || 0),
          String(item.adjustment.note || ""),
        ]),
        fileName: `PG_Salary_Summary_${startDate}_${endDate}.xlsx`,
      });
    } catch (error) {
      console.error("Payroll summary export failed:", error);
      Swal.fire(
        "Export ไม่สำเร็จ",
        error instanceof Error
          ? error.message
          : "ไม่สามารถส่งออกไฟล์สรุปเงินเดือนได้",
        "error",
      );
    }
  };

  const exportBaIncomeWorkbook = async () => {
    if (payrollPeriodMode !== "MONTHLY" || !selectedMonth) return;

    const baRows = accountingRows.filter(
      (item) => String(item.companyTag || "").trim().toUpperCase() === "BA",
    );
    if (baRows.length === 0) {
      Swal.fire("ไม่มีข้อมูล BA", "ไม่พบพนักงาน BA ในตัวกรองนี้", "info");
      return;
    }

    try {
      const commissionPeriod = getSalaryPeriodForMonth(selectedMonth);
      const salesResult = await getAdminUserSkuSalesReportAction({
        startDate: commissionPeriod.commissionStartDate,
        endDate: commissionPeriod.commissionEndDate,
      });
      if (!salesResult.success) {
        throw new Error(salesResult.message || "โหลดรายละเอียด commission ไม่สำเร็จ");
      }

      const workbook = new ExcelJS.Workbook();
      workbook.creator = COMPANY_BRANDING.nameEnglish;
      workbook.created = new Date();
      const payrollDateRange = `${startDate.split("-").reverse().join("/")} - ${endDate.split("-").reverse().join("/")}`;
      const periodLabel = `รอบค่าแรง ${startDate} ถึง ${endDate} | รอบ Commission ${commissionPeriod.commissionStartDate} ถึง ${commissionPeriod.commissionEndDate}`;
      const payrollHeaders = [
        "No.",
        "BA Area Code",
        "ชื่อ - นามสกุล",
        "วันที่/งวดทำงาน",
        "ค่าแรง/Day",
        "รวมวันทำงาน",
        "ค่าแรง",
        "KPI",
        "Commission",
        "Total",
        "หัก ณ ที่จ่าย 3%",
        "ค่าใช้จ่ายอื่นๆ",
        "รวมทำจ่ายทั้งสิ้น",
        "หมายเหตุ",
        "หมายเลขบัตรประชาชน",
        "ที่อยู่ตามบัตรประชาชน",
        "รหัสไปรษณีย์",
        "บัญชีธนาคาร",
        "สาขา",
        "เลขที่บัญชี",
      ];
      const payrollSheet = addBaWorksheet(workbook, {
        name: "BA RVI",
        title: `สรุปค่าแรงพนักงาน BA ประจำเดือน ${selectedMonth}`,
        period: periodLabel,
        headers: payrollHeaders,
        widths: [8, 15, 32, 24, 13, 14, 14, 12, 14, 14, 16, 15, 18, 24, 22, 38, 14, 18, 18, 22],
      });
      payrollSheet.getCell("A3").value =
        "ข้อมูลเลขบัตรประชาชน ที่อยู่ และบัญชีธนาคารไม่ได้จัดเก็บในระบบ จึงเว้นว่างสำหรับฝ่ายบัญชี";
      payrollSheet.getCell("A3").font = { italic: true, size: 9, color: { argb: "64748B" } };
      payrollSheet.mergeCells(3, 1, 3, payrollHeaders.length);
      const payrollValues = baRows.map((item, index) => [
        index + 1,
        getEmployeeKey(item),
        String(item.displayName || ""),
        payrollDateRange,
        Number(item.baseSalaryRate || 0),
        Number(item.workDaysCount || 0),
        Number(item.totalDailyWage || 0),
        Number(item.totalKpiAmount || 0),
        Number(item.totalCommission || 0),
        Number(item.taxableTotal || 0),
        Number(item.withholdingTax || 0),
        Number(item.adjustment.otherExpenses || 0),
        Number(item.netPayable || 0),
        String(item.adjustment.note || ""),
        "",
        "",
        "",
        "",
        "",
        "",
      ]);
      payrollValues.forEach((values) => styleBaDataRow(payrollSheet.addRow(values)));
      const payrollTotal = payrollSheet.addRow([
        "",
        "",
        "Total",
        "",
        "",
        baRows.reduce((sum, item) => sum + Number(item.workDaysCount || 0), 0),
        baRows.reduce((sum, item) => sum + Number(item.totalDailyWage || 0), 0),
        baRows.reduce((sum, item) => sum + Number(item.totalKpiAmount || 0), 0),
        baRows.reduce((sum, item) => sum + Number(item.totalCommission || 0), 0),
        baRows.reduce((sum, item) => sum + Number(item.taxableTotal || 0), 0),
        baRows.reduce((sum, item) => sum + Number(item.withholdingTax || 0), 0),
        baRows.reduce(
          (sum, item) => sum + Number(item.adjustment.otherExpenses || 0),
          0,
        ),
        baRows.reduce((sum, item) => sum + Number(item.netPayable || 0), 0),
      ]);
      payrollTotal.font = { bold: true };
      styleBaDataRow(payrollTotal);

      const commissionMonth = commissionPeriod.commissionStartDate.slice(0, 7);
      const monthDays = new Date(
        Number(commissionMonth.slice(0, 4)),
        Number(commissionMonth.slice(5, 7)),
        0,
      ).getDate();
      const commissionHeaders = [
        "No.",
        "Area",
        "Name",
        "วันทำงาน (งวดค่าแรง)",
        "Target",
        "Total",
        "%Ach",
        ...Array.from({ length: 31 }, (_, index) => String(index + 1)),
        ">Target",
        "Commission",
      ];
      const commissionSheet = addBaWorksheet(workbook, {
        name: "BA Performance",
        title: `สรุปค่าคอมมิชชั่น ประจำเดือน ${selectedMonth}`,
        period: `ยอดขายที่นำมาคำนวณตามข้อมูล Commission ในระบบ (${commissionPeriod.commissionStartDate} ถึง ${commissionPeriod.commissionEndDate})`,
        headers: commissionHeaders,
        widths: [
          8,
          14,
          32,
          18,
          13,
          13,
          12,
          ...Array.from({ length: 31 }, () => 9),
          12,
          15,
        ],
      });
      const commissionSummary = baRows.map((item, index) => {
        const byDay = new Map<number, number>();
        let target = 0;
        let total = 0;
        for (const detail of item.dailyBreakdown || []) {
          const date = String(detail.date || "");
          const day = Number(date.slice(8, 10));
          const quantity = Number(detail.creditedSales || 0);
          if (day > 0 && day <= monthDays) {
            byDay.set(day, (byDay.get(day) || 0) + quantity);
            total += quantity;
          }
          target += Number(detail.targetQty || 0);
        }
        return {
          values: [
            index + 1,
            getEmployeeKey(item),
            String(item.displayName || ""),
            Number(item.workDaysCount || 0),
            target,
            total,
            target > 0 ? total / target : 0,
            ...Array.from({ length: 31 }, (_, day) => byDay.get(day + 1) || 0),
            Math.max(0, total - target),
            Number(item.totalCommission || 0),
          ],
          target,
          total,
        };
      });
      commissionSummary.forEach(({ values }) => {
        const row = commissionSheet.addRow(values);
        row.getCell(7).numFmt = "0.0%";
        styleBaDataRow(row);
      });
      const commissionTotal = commissionSheet.addRow([
        "",
        "",
        "Total",
        "",
        commissionSummary.reduce((sum, item) => sum + item.target, 0),
        commissionSummary.reduce((sum, item) => sum + item.total, 0),
        "",
        ...Array.from({ length: 31 }, (_, day) =>
          commissionSummary.reduce(
            (sum, item) => sum + Number(item.values[7 + day] || 0),
            0,
          ),
        ),
        commissionSummary.reduce(
          (sum, item) => sum + Number(item.values[38] || 0),
          0,
        ),
        baRows.reduce((sum, item) => sum + Number(item.totalCommission || 0), 0),
      ]);
      commissionTotal.font = { bold: true };
      styleBaDataRow(commissionTotal);

      const salesByUserId = new Map(
        (salesResult.data || []).map((item: any) => [
          String(item.userId),
          item,
        ]),
      );
      const productByKey = new Map(
        (salesResult.products || []).map((product: any) => [
          String(product.key),
          product,
        ]),
      );
      const usedSheetNames = new Set(["BA RVI", "BA Performance"]);

      baRows.forEach((item, index) => {
        const employeeCode = getEmployeeKey(item) || `BA${index + 1}`;
        const baseSheetName = `BA ${employeeCode}`.slice(0, 31);
        let sheetName = baseSheetName;
        let suffix = 2;
        while (usedSheetNames.has(sheetName)) {
          sheetName = `${baseSheetName.slice(0, 27)} ${suffix++}`;
        }
        usedSheetNames.add(sheetName);

        const headers = [
          "No.",
          "Store Code / SKU Code",
          "Store Name / Product",
          "Daily TG",
          "Day",
          "Target",
          "Total",
          "%Ach",
          ...Array.from({ length: 31 }, (_, day) => String(day + 1)),
        ];
        const worksheet = addBaWorksheet(workbook, {
          name: sheetName,
          title: `${employeeCode} - ${String(item.displayName || "")}`,
          period: `สรุปยอดขาย/Commission เดือน ${commissionMonth} (${commissionPeriod.commissionStartDate} ถึง ${commissionPeriod.commissionEndDate})`,
          headers,
          widths: [8, 20, 36, 13, 10, 13, 13, 12, ...Array.from({ length: 31 }, () => 9)],
        });
        const employeeSales = salesByUserId.get(String(item.userId));
        const stores = new Map<
          string,
          {
            storeCode: string;
            storeName: string;
            products: Map<string, Map<number, number>>;
          }
        >();
        for (const dayData of employeeSales?.dailySalesByDate || []) {
          const day = Number(String(dayData.date || "").slice(8, 10));
          if (!day || day > monthDays) continue;
          for (const store of dayData.stores || []) {
            const storeCode = String(store.storeCode || "");
            const storeName = String(store.storeName || "");
            const storeKey = `${storeCode}|${storeName}`;
            if (!stores.has(storeKey)) {
              stores.set(storeKey, {
                storeCode,
                storeName,
                products: new Map(),
              });
            }
            const storeEntry = stores.get(storeKey)!;
            for (const [productKey, sale] of Object.entries(
              store.salesBySku || {},
            )) {
              const quantity = Number((sale as any)?.quantity || 0);
              if (!quantity) continue;
              if (!storeEntry.products.has(productKey)) {
                storeEntry.products.set(productKey, new Map());
              }
              const quantities = storeEntry.products.get(productKey)!;
              quantities.set(day, (quantities.get(day) || 0) + quantity);
            }
          }
        }

        let lineNumber = 0;
        const grandTotalByDay = Array(31).fill(0) as number[];
        for (const store of stores.values()) {
          const storeTotalByDay = Array(31).fill(0) as number[];
          for (const quantities of store.products.values()) {
            quantities.forEach((quantity, day) => {
              storeTotalByDay[day - 1] += quantity;
              grandTotalByDay[day - 1] += quantity;
            });
          }
          const storeTotalQuantity = storeTotalByDay.reduce(
            (sum, quantity) => sum + quantity,
            0,
          );
          const storeRow = worksheet.addRow([
            "",
            store.storeCode,
            store.storeName,
            "",
            "",
            "",
            storeTotalQuantity,
            "",
            ...storeTotalByDay,
          ]);
          storeRow.font = { bold: true, color: { argb: "17365D" } };
          styleBaDataRow(storeRow);
          for (const [productKey, quantities] of store.products) {
            const product: any = productByKey.get(productKey);
            const dailyQuantities = Array.from({ length: 31 }, (_, day) => {
              const quantity = quantities.get(day + 1) || 0;
              return quantity;
            });
            const total = dailyQuantities.reduce((sum, quantity) => sum + quantity, 0);
            const row = worksheet.addRow([
              ++lineNumber,
              String(product?.skuCode || product?.barcode || productKey),
              String(product?.name || productKey),
              "",
              "",
              "",
              total,
              "",
              ...dailyQuantities,
            ]);
            styleBaDataRow(row);
          }
        }
        const grandTotal = worksheet.addRow([
          "",
          "",
          "Grand Total",
          "",
          "",
          "",
          grandTotalByDay.reduce((sum, quantity) => sum + quantity, 0),
          "",
          ...grandTotalByDay,
        ]);
        grandTotal.font = { bold: true };
        styleBaDataRow(grandTotal);
        if (lineNumber === 0) {
          worksheet.addRow([
            "",
            "",
            "ไม่พบข้อมูลยอดขายรายสินค้าในงวด Commission นี้",
          ]);
        }
      });

      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `BA_Income_Summary_${selectedMonth}.xlsx`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      console.error("BA income workbook export failed:", error);
      Swal.fire(
        "Export ไม่สำเร็จ",
        error instanceof Error ? error.message : "ไม่สามารถส่งออกแบบฟอร์มรายได้ BA ได้",
        "error",
      );
    }
  };

  return (
    <div className="min-h-screen bg-blue-800 text-slate-800 font-sans antialiased p-6">
      <style jsx global>{`
        @media screen {
          .accounting-print {
            display: none;
          }
        }
        @media print {
          @page {
            size: A4 landscape;
            margin: 5mm;
          }
          body * {
            visibility: hidden !important;
          }
          .accounting-print,
          .accounting-print * {
            visibility: visible !important;
          }
          .accounting-print {
            display: block !important;
            position: absolute;
            inset: 0;
            width: 100%;
            padding: 5mm;
            background: #eaf4ff !important;
            color: #111827 !important;
            font-size: 9px !important;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          .accounting-print::before {
            content: "RIVERPRO INTERTRADE";
            position: fixed;
            top: 50%;
            left: 50%;
            z-index: 0;
            color: rgba(100, 116, 139, 0.075);
            font-size: 54px;
            font-weight: 900;
            letter-spacing: 0.12em;
            white-space: nowrap;
            transform: translate(-50%, -50%) rotate(-28deg);
            pointer-events: none;
          }
          .accounting-print > * {
            position: relative;
            z-index: 1;
          }
          .accounting-company-header {
            display: grid;
            grid-template-columns: 62px minmax(0, 1fr) auto;
            align-items: start;
            gap: 12px;
            margin-bottom: 10px;
            width: 100%;
          }
          .accounting-company-header img {
            width: 62px;
            height: 54px;
            object-fit: contain;
          }
          .accounting-company-details {
            text-align: left;
            line-height: 1.45;
          }
          .accounting-print-date {
            padding-top: 2px;
            text-align: right;
            white-space: nowrap;
            font-size: 8px;
            font-weight: 700;
          }
          .accounting-company-name-th {
            font-size: 12px;
            font-weight: 800;
          }
          .accounting-company-name-en {
            font-size: 10px;
            font-weight: 700;
          }
          .accounting-company-address {
            font-size: 8px;
            white-space: pre-line;
          }
          nav,
          .no-print {
            display: none !important;
          }
          body {
            background-color: #ffffff !important;
            font-size: 8px !important;
          }
          main {
            max-width: 100% !important;
            padding: 0 !important;
          }
          table {
            width: 100% !important;
            font-size: 8px !important;
          }
          th,
          td {
            padding: 3px !important;
          }
          .accounting-print table {
            border-collapse: collapse;
            width: 100%;
          }
          .accounting-print th,
          .accounting-print td {
            border: 1px solid #64748b !important;
            color: #111827 !important;
            padding: 5px !important;
          }
          .accounting-print thead th {
            background-color: #131b6c !important;
            color: #ffffff !important;
          }
          .accounting-print tbody td {
            background-color: #eaf4ff !important;
          }
          .accounting-print tfoot th {
            background-color: #dceaff !important;
          }
          .accounting-signatures {
            display: grid;
            grid-template-columns: repeat(3, 1fr);
            gap: 24px;
            margin-top: 28px;
          }
          .accounting-signatures > div {
            border-top: 1px solid #334155;
            padding-top: 5px;
            text-align: center;
          }
        }
      `}</style>

      <div className="max-w-7xl mx-auto space-y-6">
        {/* HEADER BAR */}
        <div className="flex flex-wrap items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-blue-900 text-white rounded-xl">
              <Wallet size={22} />
            </div>
            <div className="text-left">
              <h1 className="text-base font-black text-slate-800">
                รายงานสรุปรายได้และเงินเดือนพนักงาน PG (Salary & Incentive
                Summary)
              </h1>
              <p className="text-xs text-slate-400 font-medium">
                {payrollPeriodMode === "MONTHLY"
                  ? "ค่าแรงวันที่ 16 เดือนก่อน–15 เดือนที่เลือก; คอมมิชชั่นใช้เดือนก่อน และ KPI ใช้เดือนที่เลือกเฉพาะรายการอนุมัติแล้ว"
                  : "คอมมิชชั่นรายวันคำนวณตาม Target; ค่าแรงรวมตามช่วงวันที่เลือก"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 no-print">
            {/* ⬅️ ปุ่มกลับหน้าหลัก ADMIN */}
            <Link
              href="/admin"
              className="flex items-center gap-1.5 px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl border border-slate-200 transition cursor-pointer shadow-xs"
            >
              <ArrowLeft size={14} /> หน้าหลัก Admin
            </Link>

            <button
              onClick={exportToExcel}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl transition cursor-pointer shadow-xs"
            >
              <Download size={14} /> Export สรุปรวม
            </button>
            <button
              onClick={exportBaIncomeWorkbook}
              disabled={loading || payrollPeriodMode !== "MONTHLY"}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-violet-700 hover:bg-violet-800 text-white text-xs font-bold rounded-xl transition cursor-pointer shadow-xs disabled:opacity-50"
            >
              <Download size={14} /> Export แบบฟอร์มรายได้ BA
            </button>
            <button
              onClick={saveAdjustments}
              disabled={savingAdjustments || loading}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold rounded-xl transition cursor-pointer shadow-xs disabled:opacity-50"
            >
              <Download size={14} />
              {savingAdjustments
                ? "กำลังบันทึก..."
                : "บันทึกค่าใช้จ่าย/หมายเหตุ"}
            </button>
            <button
              onClick={() => startBrandedPrint("WAGE")}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold rounded-xl transition cursor-pointer shadow-xs"
            >
              <Printer size={14} /> พิมพ์สรุปค่าแรง
            </button>
            <button
              onClick={() => startBrandedPrint("COMMISSION")}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-amber-700 hover:bg-amber-800 text-white text-xs font-bold rounded-xl transition cursor-pointer shadow-xs"
            >
              <Printer size={14} /> พิมพ์ค่าคอมมิชชั่น
            </button>
            <button
              onClick={exportKpiReport}
              disabled={loadingKpiReport || payrollPeriodMode !== "MONTHLY"}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold rounded-xl transition cursor-pointer shadow-xs disabled:opacity-50"
            >
              <Download size={14} /> Export KPI
            </button>
            <button
              onClick={printKpiReport}
              disabled={loadingKpiReport || payrollPeriodMode !== "MONTHLY"}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-teal-900 hover:bg-teal-950 text-white text-xs font-bold rounded-xl transition cursor-pointer shadow-xs disabled:opacity-50"
            >
              <Printer size={14} /> พิมพ์ KPI
            </button>
            <button
              onClick={loadData}
              className={`p-2 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 transition cursor-pointer ${
                loading ? "animate-spin" : ""
              }`}
            >
              <RefreshCw size={16} className="text-slate-600" />
            </button>
          </div>
        </div>

        {/* 📊 KPI SUMMARY CARDS */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 text-left">
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex items-center gap-3">
            <div className="p-3 bg-blue-50 text-blue-600 rounded-xl">
              <UserCheck size={20} />
            </div>
            <div>
              <span className="text-[10px] font-bold text-slate-400 block uppercase">
                จำนวนพนักงานที่มีรายได้ในงวด
              </span>
              <span className="text-lg font-black text-slate-800 block">
                {totalStaffCount} คน
              </span>
            </div>
          </div>

          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex items-center gap-3">
            <div className="p-3 bg-slate-100 text-slate-700 rounded-xl">
              <DollarSign size={20} />
            </div>
            <div>
              <span className="text-[10px] font-bold text-slate-400 block uppercase">
                ยอดรวมค่าแรง
              </span>
              <span className="text-lg font-black text-slate-800 block">
                {totalWagesSum.toLocaleString()} ฿
              </span>
            </div>
          </div>

          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex items-center gap-3">
            <div className="p-3 bg-amber-50 text-amber-600 rounded-xl">
              <Coins size={20} />
            </div>
            <div>
              <span className="text-[10px] font-bold text-slate-400 block uppercase">
                ยอดรวมค่าคอมมิชชั่น
              </span>
              <span className="text-lg font-black text-amber-600 block">
                {totalCommissionSum.toLocaleString()} ฿
              </span>
            </div>
          </div>

          <div className="bg-white p-4 rounded-2xl border border-teal-200 shadow-xs flex items-center gap-3">
            <div className="p-3 bg-teal-50 text-teal-700 rounded-xl">
              <Award size={20} />
            </div>
            <div>
              <span className="text-[10px] font-bold text-slate-400 block uppercase">
                ยอดรวม KPI BA{" "}
                {payrollPeriodMode === "MONTHLY"
                  ? "ประจำเดือน"
                  : "(เลือกรายเดือนเพื่อรวม)"}
              </span>
              <span className="text-lg font-black text-teal-700 block">
                {totalKpiSum.toLocaleString()} ฿
              </span>
            </div>
          </div>

          <div className="bg-white p-4 rounded-2xl border border-blue-200 bg-gradient-to-r from-blue-50/40 to-emerald-50/40 shadow-xs flex items-center gap-3">
            <div className="p-3 bg-emerald-600 text-white rounded-xl">
              <Award size={20} />
            </div>
            <div>
              <span className="text-[10px] font-bold text-emerald-800 block uppercase">
                ยอดจ่ายรวมสุทธิทั้งหมด
              </span>
              <span className="text-lg font-black text-emerald-700 block">
                {totalNetPayableSum.toLocaleString()} ฿
              </span>
            </div>
          </div>
        </div>

        {/* 🔍 FILTER BAR */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3 no-print text-left">
          <div className="flex items-center gap-2">
            <Filter size={16} className="text-blue-600" />
            <span className="text-xs font-black text-slate-700">
              ตัวกรองช่วงเวลา & พนักงาน:
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            <div className="flex items-center gap-1 rounded-lg border border-slate-200 p-1">
              <button
                type="button"
                onClick={() => handlePayrollPeriodModeChange("DAILY")}
                aria-pressed={payrollPeriodMode === "DAILY"}
                className={`rounded-md px-3 py-1.5 font-bold ${payrollPeriodMode === "DAILY" ? "bg-blue-800 text-white" : "text-slate-600 hover:bg-slate-100"}`}
              >
                รายวัน
              </button>
              <button
                type="button"
                onClick={() => handlePayrollPeriodModeChange("MONTHLY")}
                disabled={payrollCycleFilter === "LEGACY_PG_3_DAY"}
                aria-pressed={payrollPeriodMode === "MONTHLY"}
                className={`rounded-md px-3 py-1.5 font-bold disabled:cursor-not-allowed disabled:opacity-40 ${payrollPeriodMode === "MONTHLY" ? "bg-blue-800 text-white" : "text-slate-600 hover:bg-slate-100"}`}
              >
                รอบค่าใช้จ่าย (16–15)
              </button>
            </div>

            <label className="flex items-center gap-1.5 font-bold text-slate-600">
              รอบจ่าย
              <select
                value={payrollCycleFilter}
                onChange={(event) =>
                  handlePayrollCycleFilterChange(
                    event.target.value as
                      | "ALL"
                      | "STANDARD"
                      | "LEGACY_PG_3_DAY",
                  )
                }
                className="px-2.5 py-1.5 border border-slate-200 rounded-xl bg-slate-50 text-xs font-bold"
              >
                <option value="STANDARD">รอบปกติ (16–15)</option>
                <option value="LEGACY_PG_3_DAY">
                  PG เดิม (ศุกร์–อาทิตย์)
                </option>
                <option value="ALL">ทุกกลุ่ม</option>
              </select>
            </label>

            {payrollPeriodMode === "MONTHLY" ? (
              <label className="flex items-center gap-1.5 font-bold text-slate-600">
                <Calendar size={14} className="text-slate-400" />
                เดือนสิ้นสุดงวด
                <input
                  type="month"
                  value={selectedMonth}
                  onChange={(event) =>
                    handleSelectedMonthChange(event.target.value)
                  }
                  className="px-2.5 py-1.5 border border-slate-200 rounded-xl bg-slate-50 text-xs font-bold"
                />
                <span className="text-[10px] text-slate-500">
                  คอมมิชชั่นใช้เดือนก่อน; KPI ใช้เดือนที่เลือก
                </span>
              </label>
            ) : (
              <div className="flex flex-wrap items-center gap-1.5">
                <Calendar size={14} className="text-slate-400" />
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="px-2.5 py-1.5 border border-slate-200 rounded-xl bg-slate-50 text-xs font-bold"
                />
                <span className="text-slate-400">ถึง</span>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="px-2.5 py-1.5 border border-slate-200 rounded-xl bg-slate-50 text-xs font-bold"
                />
                {payrollCycleFilter === "LEGACY_PG_3_DAY" && (
                  <span className="text-[10px] font-bold text-purple-700">
                    รอบ PG เดิม: เลือกช่วงศุกร์–อาทิตย์; ค่าแรงและคอมมิชชั่นคิดในช่วงนี้
                  </span>
                )}
              </div>
            )}

            <div className="relative">
              <Search
                size={14}
                className="absolute left-2.5 top-2 text-slate-400"
              />
              <input
                type="text"
                placeholder="ค้นหาชื่อ PG / รหัส / สาขา..."
                value={searchKeyword}
                onChange={(e) => setSearchKeyword(e.target.value)}
                className="pl-8 pr-3 py-1.5 border border-slate-200 rounded-xl bg-slate-50 text-xs font-medium w-60"
              />
            </div>

            <label className="flex items-center gap-1.5 font-bold text-slate-600">
              พนักงาน
              <select
                value={selectedEmployeeId}
                onChange={(event) => setSelectedEmployeeId(event.target.value)}
                className="px-2.5 py-1.5 border border-slate-200 rounded-xl bg-slate-50 text-xs font-bold max-w-56"
              >
                <option value="ALL">ทุกคน</option>
                {employeeOptions.map((item) => (
                  <option key={String(item.userId)} value={String(item.userId)}>
                    {item.displayName} ({getEmployeeKey(item)})
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        {adjustmentLoadError && (
          <p
            role="alert"
            className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900 no-print"
          >
            โหลดค่าใช้จ่ายอื่น/หมายเหตุไม่สำเร็จ กรุณาตรวจสอบ migration
            payroll_summary_adjustments: {adjustmentLoadError}
          </p>
        )}

        {/* 📋 TABLE SUMMARY REPORT */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden text-left">
          <div className="p-4 border-b border-slate-100 flex justify-between items-center">
            <h3 className="text-xs font-black text-slate-800 flex items-center gap-2">
              <Building2 size={16} className="text-blue-600" />
              ตารางคำนวณรายได้สุทธิประจำงวด (ค่าแรง + คอมมิชชั่น + KPI BA)
            </h3>
            <span className="text-[10px] text-slate-400 font-bold">
              ทั้งหมด {filteredData.length} รายการ
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-[11px] border-collapse">
              <thead className="bg-slate-100 text-slate-600 font-black uppercase border-b border-slate-200">
                <tr>
                  <th className="p-2.5 border border-slate-200 text-center">
                    ลำดับ
                  </th>
                  <th className="p-2.5 border border-slate-200">
                    รหัส / ชื่อพนักงาน
                  </th>
                  <th className="p-2.5 border border-slate-200">
                    จุดปฏิบัติงานหลัก
                  </th>
                  <th className="p-2.5 border border-slate-200 text-center">
                    จำนวนวันทำงาน
                  </th>
                  <th className="p-2.5 border border-slate-200 text-right">
                    ค่าแรง/วัน / เงินเดือน
                  </th>
                  <th className="p-2.5 border border-slate-200 text-right bg-slate-200/50">
                    รวมค่าแรง / เงินเดือน
                  </th>
                  <th className="p-2.5 border border-slate-200 text-center">
                    ยอดขายสะสม
                  </th>
                  <th className="p-2.5 border border-slate-200 text-right bg-amber-50/50">
                    ค่าคอมมิชชั่น
                  </th>
                  <th className="p-2.5 border border-slate-200 text-right bg-teal-50/60">
                    KPI BA
                  </th>
                  <th className="p-2.5 border border-slate-200 text-right">
                    ค่าใช้จ่ายอื่นๆ
                  </th>
                  <th className="p-2.5 border border-slate-200 text-right">
                    หัก ณ ที่จ่าย 3%
                  </th>
                  <th className="p-2.5 border border-slate-200 text-right bg-emerald-100/50 text-emerald-900">
                    💰 ยอดจ่ายสุทธิ
                  </th>
                  <th className="p-2.5 border border-slate-200">หมายเหตุ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                {accountingRows.map((item, idx) => (
                  <tr
                    key={item.userId}
                    className="hover:bg-slate-50 transition"
                  >
                    <td className="p-2.5 border border-slate-200 text-center font-bold text-slate-400">
                      {idx + 1}
                    </td>
                    <td className="p-2.5 border border-slate-200">
                      <div className="font-bold text-slate-800">
                        {item.displayName}
                      </div>
                      <div className="text-[9px] font-mono text-slate-400">
                        {item.employeeCode ||
                          item.empId ||
                          item.employeeId ||
                          item.username ||
                          "-"}
                      </div>
                      {item.username &&
                        item.username !==
                          (item.employeeCode ||
                            item.empId ||
                            item.employeeId) && (
                          <div className="text-[9px] font-mono text-slate-400">
                            {item.username}
                          </div>
                        )}
                    </td>
                    <td className="p-2.5 border border-slate-200 font-bold text-slate-700">
                      {item.storeName}
                    </td>
                    {/* ปรับให้รองรับทศนิยมสวยงาม */}
                    <td className="p-2.5 border border-slate-200 text-center font-mono font-bold text-blue-600">
                      {Number(item.workDaysCount).toLocaleString("th-TH", {
                        minimumFractionDigits: 0,
                        maximumFractionDigits: 1,
                      })}{" "}
                      วัน
                    </td>
                    <td className="p-2.5 border border-slate-200 text-right font-mono">
                      {item.baseSalaryRate.toLocaleString()} ฿
                      {item.isMonthly ? " (เงินเดือน)" : ""}
                    </td>
                    <td className="p-2.5 border border-slate-200 text-right font-mono font-bold text-slate-800 bg-slate-50">
                      {item.totalDailyWage.toLocaleString()} ฿
                    </td>
                    <td className="p-2.5 border border-slate-200 text-center font-mono font-bold text-slate-600">
                      {item.totalPacks} แพ็ค
                    </td>
                    <td className="p-2.5 border border-slate-200 text-right font-mono font-bold text-amber-600 bg-amber-50/30">
                      +{item.totalCommission.toLocaleString()} ฿
                    </td>
                    <td className="p-2.5 border border-slate-200 text-right font-mono font-bold text-teal-700 bg-teal-50/30">
                      +{(item.totalKpiAmount || 0).toLocaleString()} ฿
                    </td>
                    <td className="p-2.5 border border-slate-200 text-right">
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        aria-label={`ค่าใช้จ่ายอื่น ${item.displayName}`}
                        value={item.adjustment.otherExpenses}
                        onChange={(event) =>
                          updateAdjustment(item, {
                            otherExpenses: event.target.value,
                          })
                        }
                        className="w-24 rounded border border-slate-200 px-2 py-1 text-right font-mono"
                      />
                    </td>
                    <td className="p-2.5 border border-slate-200 text-right font-mono">
                      {item.withholdingTax.toLocaleString()} ฿
                    </td>
                    <td className="p-2.5 border border-slate-200 text-right font-mono font-black text-emerald-600 bg-emerald-50/50 text-xs">
                      {item.netPayable.toLocaleString()} ฿
                    </td>
                    <td className="p-2.5 border border-slate-200">
                      <input
                        type="text"
                        maxLength={1000}
                        aria-label={`หมายเหตุ ${item.displayName}`}
                        value={item.adjustment.note}
                        onChange={(event) =>
                          updateAdjustment(item, { note: event.target.value })
                        }
                        className="w-40 rounded border border-slate-200 px-2 py-1"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        {printKind && (
          <section className="accounting-print">
            <header className="accounting-company-header">
              <img
                className="accounting-company-logo"
                src="/rvp.png"
                alt="Riverpro Intertrade logo"
              />
              <div className="accounting-company-details">
                <div className="accounting-company-name-th">
                  {COMPANY_BRANDING.nameThai}
                </div>
                <div className="accounting-company-name-en">
                  {COMPANY_BRANDING.nameEnglish}
                </div>
                <div className="accounting-company-address">
                  {COMPANY_BRANDING.headOffice}
                </div>
                <div className="accounting-company-address">
                  {COMPANY_BRANDING.address}
                </div>
                <div className="accounting-company-address">
                  {COMPANY_BRANDING.contact}
                </div>
              </div>
              <time className="accounting-print-date">
                Print Out: {printOutDate}
              </time>
            </header>
            <h1 className="mb-1 text-center text-lg font-bold">
              {printKind === "WAGE"
                ? "สรุปค่าแรงพนักงานประจำงวด"
                : printKind === "COMMISSION"
                  ? "สรุปค่าคอมมิชชั่นพนักงาน"
                  : "สรุปคะแนนและเงินค่า KPI ที่อนุมัติแล้ว"}
            </h1>
            <p className="mb-4 text-center">
              {printKind === "KPI"
                ? `รอบ KPI ${selectedMonth}`
                : `รอบค่าใช้จ่าย ${startDate} ถึง ${endDate}`}
            </p>

            {printKind === "WAGE" && (
              <>
                <table>
                  <thead>
                    <tr>
                      <th>ลำดับ</th>
                      <th>รหัสพนักงาน</th>
                      <th>ชื่อพนักงาน</th>
                      <th>วันทำงาน</th>
                      <th>ค่าแรง/เงินเดือน</th>
                      <th>KPI</th>
                      <th>คอมมิชชั่น</th>
                      <th>ค่าใช้จ่ายอื่นๆ</th>
                      <th>หัก ณ ที่จ่าย 3%</th>
                      <th>ยอดจ่ายสุทธิ</th>
                      <th>หมายเหตุ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {accountingRows.map((item, index) => (
                      <tr key={item.userId}>
                        <td>{index + 1}</td>
                        <td>{getEmployeeKey(item)}</td>
                        <td>{item.displayName}</td>
                        <td>{item.workDaysCount}</td>
                        <td>
                          {Number(item.totalDailyWage || 0).toLocaleString()}
                        </td>
                        <td>
                          {Number(item.totalKpiAmount || 0).toLocaleString()}
                        </td>
                        <td>
                          {Number(item.totalCommission || 0).toLocaleString()}
                        </td>
                        <td>
                          {Number(
                            item.adjustment.otherExpenses || 0,
                          ).toLocaleString()}
                        </td>
                        <td>{item.withholdingTax.toLocaleString()}</td>
                        <td>{item.netPayable.toLocaleString()}</td>
                        <td>{item.adjustment.note}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <th colSpan={8}>รวมทั้งสิ้น</th>
                      <th>
                        {accountingRows
                          .reduce((sum, item) => sum + item.withholdingTax, 0)
                          .toLocaleString()}
                      </th>
                      <th>{totalNetPayableSum.toLocaleString()}</th>
                      <th />
                    </tr>
                  </tfoot>
                </table>
                <div className="accounting-signatures">
                  <div>ผู้จัดทำ</div>
                  <div>ผู้ตรวจสอบ</div>
                  <div>ผู้อนุมัติ</div>
                </div>
              </>
            )}

            {printKind === "COMMISSION" && (
              <>
                <table>
                  <thead>
                    <tr>
                      <th>ลำดับ</th>
                      <th>รหัสพนักงาน</th>
                      <th>ชื่อพนักงาน</th>
                      <th>จุดปฏิบัติงาน</th>
                      <th>ยอดขายสะสม (แพ็ค)</th>
                      <th>ค่าคอมมิชชั่น (บาท)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredData.map((item, index) => (
                      <tr key={item.userId}>
                        <td>{index + 1}</td>
                        <td>{getEmployeeKey(item)}</td>
                        <td>{item.displayName}</td>
                        <td>{item.storeName}</td>
                        <td>{Number(item.totalPacks || 0).toLocaleString()}</td>
                        <td>
                          {Number(item.totalCommission || 0).toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <th colSpan={5}>รวมทั้งสิ้น</th>
                      <th>{totalCommissionSum.toLocaleString()}</th>
                    </tr>
                  </tfoot>
                </table>
                <div className="accounting-signatures">
                  <div>ผู้จัดทำ</div>
                  <div>ผู้ตรวจสอบ</div>
                  <div>ผู้อนุมัติ</div>
                </div>
              </>
            )}

            {printKind === "KPI" && (
              <>
                <table>
                  <thead>
                    <tr>
                      <th>ลำดับ</th>
                      <th>รหัสพนักงาน</th>
                      <th>ชื่อพนักงาน</th>
                      <th>แหล่งข้อมูล</th>
                      <th>ประเภท KPI</th>
                      <th>คะแนน (%)</th>
                      <th>จำนวนเงิน (บาท)</th>
                      <th>สาขา</th>
                      <th>หมายเหตุ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {kpiReportRows.map((item, index) => (
                      <tr
                        key={`${item.source}:${item.employeeId}:${item.assessmentType}:${index}`}
                      >
                        <td>{index + 1}</td>
                        <td>{item.employeeId}</td>
                        <td>{item.employeeName}</td>
                        <td>{item.source}</td>
                        <td>{item.assessmentType}</td>
                        <td>{item.scorePercent ?? "-"}</td>
                        <td>{Number(item.amount || 0).toLocaleString()}</td>
                        <td>{item.storeName}</td>
                        <td>{item.note}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <th colSpan={6}>รวม KPI ที่อนุมัติ</th>
                      <th>
                        {kpiReportRows
                          .reduce(
                            (sum, item) => sum + Number(item.amount || 0),
                            0,
                          )
                          .toLocaleString()}
                      </th>
                      <th colSpan={2} />
                    </tr>
                  </tfoot>
                </table>
                <div className="accounting-signatures">
                  <div>ผู้จัดทำ</div>
                  <div>ผู้ตรวจสอบ</div>
                  <div>ผู้อนุมัติ</div>
                </div>
              </>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
