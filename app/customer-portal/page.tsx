"use client";

import { createClient } from "@supabase/supabase-js";
import React, { useState, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import {
  Users,
  BarChart3,
  TrendingUp,
  Download,
  Printer,
  RefreshCw,
  ShoppingBag,
  Filter,
  MessageCircle,
  CheckCircle2,
  Clock,
  Calendar,
  Layers,
  DollarSign,
  Percent,
  PlusCircle,
  Edit3,
  X,
  Save,
  Image as ImageIcon,
  Upload,
  Tag,
  LogOut,
  Video,
} from "lucide-react";
import Link from "next/link";
import ThemeToggle from "@/app/components/ThemeToggle";
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";
import {
  getCustomerPortalAdminAccess,
  getCustomerPortalAdminStoresByUserAction,
  getCustomerFullActivityReport,
  getPromotionGiftReceiptsAction,
  adminSaveReportWithImagesAction,
  getAdminSalarySummaryReportAction,
} from "../dashboard/actions";
import ExcelJS from "exceljs";
import { saveAs } from "file-saver";
import Swal from "sweetalert2";
import { handleLogout } from "../login/actions";
import ReportChartBuilder, {
  PrismBarShape,
  type ReportChartDimension,
  type ReportChartMetric,
} from "../components/ReportChartBuilder";

// ==========================================
// 1. Type Interfaces
// ==========================================
export interface ReportProduct {
  barcode: string;
  label: string;
  shortLabel: string;
  bgClass: string;
  color: string;
  gradStart?: string;
  gradEnd?: string;
}

export interface CompetitorItem {
  key: string;
  label: string;
  bgClass?: string;
  color?: string;
  gradStart?: string;
  gradEnd?: string;
}

// ==========================================
// 2. ประกาศตัวแปร COMPETITOR_ITEMS
// ==========================================
const COMPETITOR_ITEMS: CompetitorItem[] = [
  { key: "cellox_satin_4", label: "เซลล็อกซ์ ซาติน แพ็ค 4 (บ.)" },
  { key: "kleenex_silky_4", label: "คลีเน็กซ์ ซิลค์กี้สมูท แพ็ค 4 (บ.)" },
  { key: "scott_safesoft_4", label: "สก็อตต์เซฟซอฟท์บ๊อกซ์แพ็ค4 (บ.)" },
  { key: "zilk_cotton_6", label: "ซิลค์ คอตตอน ชำระแพ็ค 6 (บ.)" },
  { key: "cellox_2ply_6", label: "เซลล็อกซ์ 2 ชั้น ชำระแพ็ค 6 (บ.)" },
  { key: "scott_extra_6", label: "สก็อตต์ เอ็กซ์ตร้า ชำระแพ็ค 6 (บ.)" },
  { key: "zilk_cotton_24", label: "ซิลค์ คอตตอน ชำระแพ็ค 24 (บ.)" },
  { key: "cellox_2ply_24", label: "เซลล็อกซ์ 2 ชั้น ชำระแพ็ค 24 (บ.)" },
  { key: "scott_extra_24", label: "สก็อตต์ เอ็กซ์ตร้า ชำระแพ็ค 24 (บ.)" },
  { key: "maxmo_hang_200", label: "แม๊กโม่แบบแขวน 200 แผ่น (บ.)" },
  { key: "maxmo_3", label: "แม๊กซ์โม่อเนกประสงค์ แพ็ค 3 (บ.)" },
  { key: "scott_3_1", label: "สก็อตต์ อเนกประสงค์ 3+1 (บ.)" },
  { key: "maxmo_6_2_green", label: "แม๊กซ์โม่ อเนกประสงค์ 6+2 เขียว (บ.)" },
  { key: "maxmo_6_2_red", label: "แม๊กซ์โม่ อเนกประสงค์ 6+2 แดง (บ.)" },
  { key: "scott_6_2_red", label: "สก็อตต์ อเนกประสงค์ 6+2 แดง (บ.)" },
];

// ==========================================
// 3. ประกาศตัวแปร REPORT_PRODUCTS พร้อม gradStart / gradEnd
// ==========================================
const REPORT_PRODUCTS: ReportProduct[] = [
  {
    barcode: "8858678423339",
    label: "มายด์ลักซูรี่ สีเขียว 90",
    shortLabel: "เขียว 90",
    bgClass: "bg-emerald-50 min-w-[180px]",
    color: "#059669",
    gradStart: "#34d399",
    gradEnd: "#059669",
  },
  {
    barcode: "8858678423681",
    label: "มายด์ลักซูรี่ สีฟ้า 90",
    shortLabel: "ฟ้า 90",
    bgClass: "bg-blue-50 min-w-[180px]",
    color: "#2563eb",
    gradStart: "#60a5fa",
    gradEnd: "#1d4ed8",
  },
  {
    barcode: "8858678422875",
    label: "มายด์ลักซูรี่ สีส้ม 100",
    shortLabel: "ส้ม 100",
    bgClass: "bg-orange-50 min-w-[180px]",
    color: "#ea580c",
    gradStart: "#fb923c",
    gradEnd: "#c2410c",
  },
  {
    barcode: "8858678423407",
    label: "มายด์โดราเอมอน แพ็ค 5",
    shortLabel: "โดราเอมอน P5",
    bgClass: "bg-sky-50 min-w-[180px]",
    color: "#0284c7",
    gradStart: "#38bdf8",
    gradEnd: "#0369a1",
  },
  {
    barcode: "8858678423063",
    label: "เทนเดอร์ เช็ดหน้า 4+1",
    shortLabel: "เทนเดอร์ เช็ดหน้า 4+1",
    bgClass: "bg-red-50 min-w-[180px]",
    color: "#dc2626",
    gradStart: "#f87171",
    gradEnd: "#b91c1c",
  },
  {
    barcode: "8851020101213",
    label: "เทนเดอร์ ชำระ 6+2",
    shortLabel: "เทนเดอร์ ชำระ 6+2",
    bgClass: "bg-rose-50 min-w-[180px]",
    color: "#e11d48",
    gradStart: "#fb7185",
    gradEnd: "#be123c",
  },
  {
    barcode: "8851020101220",
    label: "เทนเดอร์ ชำระ 24+6",
    shortLabel: "เทนเดอร์ ชำระ 24+6",
    bgClass: "bg-rose-100 min-w-[180px]",
    color: "#be123c",
    gradStart: "#fda4af",
    gradEnd: "#881337",
  },
  {
    barcode: "8858678422769",
    label: "เทนเดอร์ อเนกประสงค์ 200",
    shortLabel: "เทนเดอร์ อเนกฯ 200",
    bgClass: "bg-amber-50 min-w-[180px]",
    color: "#d97706",
    gradStart: "#fcd34d",
    gradEnd: "#b45309",
  },
  {
    barcode: "8858678422752",
    label: "เทนเดอร์ อเนกประสงค์ 3+1",
    shortLabel: "เทนเดอร์ อเนกฯ 3+1",
    bgClass: "bg-amber-100 min-w-[180px]",
    color: "#b45309",
    gradStart: "#fde047",
    gradEnd: "#78350f",
  },
  {
    barcode: "8858678421304",
    label: "เทนเดอร์ อเนกประสงค์ 6+2",
    shortLabel: "เทนเดอร์ อเนกฯ 6+2",
    bgClass: "bg-yellow-100 min-w-[180px]",
    color: "#a16207",
    gradStart: "#fef08a",
    gradEnd: "#713f12",
  },
];

function getProductChartPalette(barcode: string) {
  let hash = 0;
  for (const character of barcode) {
    hash = (hash * 31 + character.charCodeAt(0)) | 0;
  }
  const hue = Math.abs(hash) % 360;
  return {
    color: `hsl(${hue} 68% 44%)`,
    gradStart: `hsl(${hue} 82% 68%)`,
    gradEnd: `hsl(${hue} 72% 38%)`,
  };
}

const PRICE_CHART_SERIES = [
  ...REPORT_PRODUCTS.map((prod) => ({
    dataKey: `our_${prod.barcode}`,
    name: `${prod.shortLabel} (เรา)`,
    color: prod.color,
    type: "our" as const,
    sourceKey: prod.barcode,
  })),
  ...COMPETITOR_ITEMS.map((comp, index) => ({
    dataKey: `competitor_${comp.key}`,
    name: comp.label.replace(" (บ.)", ""),
    color: [
      "#e11d48",
      "#be123c",
      "#9f1239",
      "#c2410c",
      "#d97706",
      "#a16207",
      "#4d7c0f",
      "#15803d",
      "#047857",
      "#0f766e",
      "#0891b2",
      "#1d4ed8",
      "#4338ca",
      "#6b21a8",
      "#a21caf",
    ][index],
    type: "competitor" as const,
    sourceKey: comp.key,
  })),
];

const CUSTOMER_CHART_DIMENSIONS: ReportChartDimension[] = [
  { key: "date", label: "วันที่" },
  { key: "account", label: "Account" },
  { key: "store", label: "สาขา" },
  { key: "user", label: "พนักงาน" },
  { key: "category", label: "Category" },
  {
    key: "itemType",
    label: "สินค้าเรา / คู่แข่ง",
    colorKey: "itemTypeColor",
  },
  { key: "skuCode", label: "SKU / สินค้า", colorKey: "skuColor" },
];

const CUSTOMER_CHART_METRICS: ReportChartMetric[] = [
  { key: "salesQty", label: "จำนวนขาย", aggregation: "sum" },
  { key: "salesAmount", label: "มูลค่าขาย (บาท)", aggregation: "sum" },
  { key: "unitPrice", label: "ราคาเฉลี่ย (บาท)", aggregation: "average" },
  { key: "stockBefore", label: "สต๊อกก่อนขาย", aggregation: "average" },
  { key: "stockAfter", label: "สต๊อกหลังขาย", aggregation: "average" },
  {
    key: "traffic",
    label: "Traffic",
    aggregation: "sum",
    uniqueBy: "reportKey",
    dimensions: ["date", "account", "store", "user"],
    seriesDimensions: ["account", "store", "user"],
  },
  {
    key: "approach",
    label: "Approach",
    aggregation: "sum",
    uniqueBy: "reportKey",
    dimensions: ["date", "account", "store", "user"],
    seriesDimensions: ["account", "store", "user"],
  },
  {
    key: "closedSales",
    label: "Closed Sales",
    aggregation: "sum",
    uniqueBy: "reportKey",
    dimensions: ["date", "account", "store", "user"],
    seriesDimensions: ["account", "store", "user"],
  },
];

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";

const supabase = createClient(supabaseUrl, supabaseAnonKey);

// 📸 Helper ย่อขนาดรูปภาพ
const compressImage = (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onerror = (error) => reject(error);
    reader.onload = (event) => {
      const img = new Image();
      img.src = event.target?.result as string;
      img.onerror = (error) => reject(error);
      img.onload = () => {
        const canvas = document.createElement("canvas");
        const MAX_WIDTH = 1000;
        let width = img.width;
        let height = img.height;

        if (width > MAX_WIDTH) {
          height = Math.round((height * MAX_WIDTH) / width);
          width = MAX_WIDTH;
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx?.drawImage(img, 0, 0, width, height);

        resolve(canvas.toDataURL("image/jpeg", 0.7));
      };
    };
  });
};

// 📸 Helper สำหรับแสดง Pop-up ดูรูปภาพขนาดใหญ่ด้วย Swal
const handleViewImage = (url: string, label: string) => {
  Swal.fire({
    title: label || "รูปภาพกิจกรรม PG หน้าร้าน",
    imageUrl: url,
    imageAlt: label || "Activity Photo",
    imageWidth: 600,
    imageHeight: "auto",
    confirmButtonColor: "#1e3a8a",
    confirmButtonText: "ปิดหน้าต่าง",
    customClass: {
      popup: "rounded-2xl",
      image: "rounded-xl shadow-md",
    },
  });
};

// 📸 กำหนดโครงสร้างคอลัมน์รูปภาพแบบแยก 1 รูปต่อ 1 คอลัมน์
const PHOTO_COLUMNS_CONFIG = [
  { key: "staffHolding", label: "พนักงานถือสินค้า", max: 1 },
  { key: "customerBasket", label: "ถ่ายคู่กับลูกค้า/ตะกร้า", max: 2 },
  { key: "atmosphere", label: "บรรยากาศหน้าร้าน", max: 2 },
  { key: "product", label: "รูปสินค้า", max: 4 },
  { key: "shelf", label: "รูปเชลฟ์ชั้นวาง", max: 4 },
  { key: "stockScanner", label: "รูปสแกนสต๊อก", max: 2 },
  { key: "competitorProduct", label: "รูปสินค้าคู่แข่ง", max: 4 },
  { key: "competitorShelf", label: "รูปเชลฟ์คู่แข่ง", max: 4 },
  { key: "competitorScanner", label: "รูปสแกนสต๊อกคู่แข่ง", max: 2 },
];

// คำนวณจำนวนคอลัมน์รูปภาพรวมทั้งหมด (1 + 2 + 2 + 4 + 4 + 2 = 15 คอลัมน์)
const TOTAL_PHOTO_COLS = PHOTO_COLUMNS_CONFIG.reduce(
  (sum, item) => sum + item.max,
  0,
);

//  Helper เช็คชื่อ Account
function getAccountName(
  storeName: string = "",
  storeCode: string = "",
  account: string = "",
) {
  const explicitAccount = account.trim();
  const normalizedAccount = explicitAccount.toLowerCase().replace(/\s+/g, "");
  if (normalizedAccount.includes("bigc")) return "Big C";
  if (normalizedAccount.includes("tops")) return "Tops";
  if (normalizedAccount.includes("lotus")) return "Lotus's";
  if (explicitAccount) return explicitAccount;

  const name = (storeName || "").toLowerCase().replace(/\s+/g, "");
  const code = (storeCode || "").toLowerCase().replace(/\s+/g, "");
  if (name.includes("bigc") || code.includes("bigc") || code.includes("pgbc")) {
    return "Big C";
  }
  if (name.includes("tops") || code.includes("tops")) {
    return "Tops";
  }
  if (name.includes("lotus") || code.includes("lotus")) {
    return "Lotus's";
  }
  return "อื่นๆ";
}

// 📦 Helper ดึงข้อมูลสินค้าแต่ละบาร์โค้ด
function getProductInfo(row: any, barcode: string, isBigC: boolean = false) {
  const prods = row.products || row.pg_daily_report_products || row.items;

  if (Array.isArray(prods) && prods.length > 0) {
    const found = prods.find(
      (p: any) =>
        String(p.barcode).trim() === String(barcode).trim() &&
        String(p.item_scope || "OUR").toUpperCase() !== "COMPETITOR",
    );

    if (found) {
      const sb = Number(found.stock_before ?? found.stockBefore ?? 0);
      const sq = Number(found.sales_qty ?? found.salesQty ?? 0);
      let sa = found.stock_after ?? found.stockAfter;
      if (sa === undefined || sa === null || sa === "") {
        sa = Math.max(0, sb - sq);
      } else {
        sa = Number(sa);
      }
      const pr = Number(found.price_our ?? found.priceOur ?? 0);
      const targetCreditedQty = Number(
        found.target_credited_qty ??
          sq * Number(found.target_credit_factor ?? found.credit_factor ?? 1),
      );
      return {
        stockBefore: sb,
        salesQty: sq,
        stockAfter: sa,
        priceOur: pr,
        targetCreditedQty,
      };
    }
  }

  // Fallback เดิมสำหรับย้อนหลัง legacy
  if (barcode === "8858678423339") {
    const sb = Number(row.stockBeforeGreen ?? row.stock_before_green90 ?? 0);
    const sq = Number(row.salesGreen ?? row.sales_qty_green90 ?? 0);
    const sa =
      row.stockAfterGreen ??
      row.stock_after_green90 ??
      Math.max(0, sb - sq * (isBigC ? 2 : 1));
    const pr = Number(row.priceGreen ?? row.price_our_green90 ?? 150);
    return { stockBefore: sb, salesQty: sq, stockAfter: sa, priceOur: pr };
  }
  if (barcode === "8858678423681") {
    const sb = Number(row.stockBeforeBlue ?? row.stock_before_blue90 ?? 0);
    const sq = Number(row.salesBlue ?? row.sales_qty_blue90 ?? 0);
    const sa =
      row.stockAfterBlue ??
      row.stock_after_blue90 ??
      Math.max(0, sb - sq * (isBigC ? 2 : 1));
    const pr = Number(row.priceBlue ?? row.price_our_blue90 ?? 142);
    return { stockBefore: sb, salesQty: sq, stockAfter: sa, priceOur: pr };
  }
  if (barcode === "8858678422875") {
    if (isBigC)
      return {
        stockBefore: "-",
        salesQty: "-",
        stockAfter: "-",
        priceOur: "-",
      };
    const sb = Number(row.stockBeforeOrange ?? row.stock_before_orange100 ?? 0);
    const sq = Number(row.salesOrange ?? row.sales_qty_orange100 ?? 0);
    const sa =
      row.stockAfterOrange ??
      row.stock_after_orange100 ??
      Math.max(0, sb - sq * 2);
    const pr = Number(row.priceOrange ?? row.price_our_orange100 ?? 100);
    return { stockBefore: sb, salesQty: sq, stockAfter: sa, priceOur: pr };
  }

  return { stockBefore: "-", salesQty: "-", stockAfter: "-", priceOur: "-" };
}

// 💰 Helper คำนวณยอดขายรวมทุก SKU ต่อแถว (ชิ้น/แพ็ค)
function getRowTotalSalesPcs(row: any): number {
  const accountName = getAccountName(
    row.storeName || row.store_name,
    row.storeCode || row.store_code,
    row.account,
  );
  const isBigC = accountName === "Big C";
  const productRows = row.products || row.pg_daily_report_products || row.items;

  if (!Array.isArray(productRows) || productRows.length === 0) {
    const green = Number(
      getProductInfo(row, "8858678423339", isBigC).salesQty || 0,
    );
    const blue = Number(
      getProductInfo(row, "8858678423681", isBigC).salesQty || 0,
    );
    const orange = Number(
      getProductInfo(row, "8858678422875", isBigC).salesQty || 0,
    );

    return isBigC ? (green + blue) * 2 : green + blue + orange * 2;
  }

  return productRows.reduce((total: number, product: any) => {
    if (String(product?.item_scope || "OUR").toUpperCase() === "COMPETITOR") {
      return total;
    }
    const quantity = Number(product?.sales_qty ?? product?.salesQty ?? 0);
    return total + (Number.isFinite(quantity) ? quantity : 0);
  }, 0);
}

function withPackTotals(rows: any[] = []) {
  return rows.map((row) => {
    const totalPacks = getRowTotalSalesPcs(row);

    return {
      ...row,
      actualPacksTotal: totalPacks,
      actualSetsTotal: totalPacks,
    };
  });
}

// 💵 Helper คำนวณ Commission รายวันจากยอดขายรวมทุก SKU
function calculateDailyCommission(totalSalesPcs: number): number {
  if (totalSalesPcs >= 40) {
    return 200 + Math.floor((totalSalesPcs - 40) / 10) * 100;
  }
  if (totalSalesPcs >= 30) {
    return 100;
  }
  return 0;
}

// 🏷️ Helper ดึงราคาคู่แข่ง
function getCompetitorVal(row: any, key: string) {
  const compObj = row.competitorPrices || row.compPrices;
  const competitorPrice =
    compObj && typeof compObj === "object" ? compObj[key] : undefined;
  const storedPrice = competitorPrice ?? row[key];
  if (storedPrice !== undefined && storedPrice !== null && storedPrice !== "") {
    return Number(storedPrice) || "-";
  }
  if (key === "cellox_satin_4" && row.compCellox) return Number(row.compCellox);
  if (key === "kleenex_silky_4" && row.compKleenex)
    return Number(row.compKleenex);
  if (key === "scott_safesoft_4" && row.compPaseo) return Number(row.compPaseo);
  return "-";
}

function getCampaignCompetitorPrice(row: any, barcode: string) {
  const productRows = row.products || row.pg_daily_report_products || row.items;
  if (!Array.isArray(productRows)) return "-";
  const found = productRows.find(
    (product: any) =>
      String(product.barcode || "").trim() === String(barcode).trim() &&
      String(product.item_scope || "").toUpperCase() === "COMPETITOR",
  );
  const price = Number(found?.competitor_price);
  return Number.isFinite(price) && price > 0 ? price : "-";
}

function getCampaignCompetitorSalesQty(row: any, barcode: string) {
  const productRows = row.products || row.pg_daily_report_products || row.items;
  if (!Array.isArray(productRows)) return "-";
  const found = productRows.find(
    (product: any) =>
      String(product.barcode || "").trim() === String(barcode).trim() &&
      String(product.item_scope || "").toUpperCase() === "COMPETITOR",
  );
  const quantity = Number(found?.sales_qty ?? found?.salesQty);
  return Number.isFinite(quantity) && quantity >= 0 ? quantity : "-";
}

// 📌 Helper แสดงผลสต๊อก
const renderStockCell = (stockValue: number | string | null | undefined) => {
  if (
    stockValue === null ||
    stockValue === undefined ||
    stockValue === "" ||
    stockValue === "-"
  ) {
    return <span className="text-slate-300 font-mono">-</span>;
  }
  const num = Number(stockValue);
  if (isNaN(num))
    return <span className="text-slate-700 font-mono">{stockValue}</span>;

  const isLowStock = num < 3;

  return (
    <span
      className={`px-1.5 py-0.5 rounded font-black font-mono transition-all ${
        isLowStock
          ? "text-rose-600 bg-rose-100/90 border border-rose-300 animate-pulse shadow-xs"
          : "text-slate-800"
      }`}
    >
      {num}
    </span>
  );
};

// 🎯 Custom Tooltip กราฟที่ 1
const CustomSalesTooltip = ({ active, payload, label }: any) => {
  if (active && payload && payload.length) {
    return (
      <div className="bg-slate-900/95 text-white p-3 rounded-xl shadow-2xl border border-slate-700 text-xs z-50 backdrop-blur-md max-h-60 overflow-y-auto">
        <p className="font-black text-blue-400 mb-1 border-b border-slate-700 pb-1">
          {label}
        </p>
        {payload.map((entry: any, index: number) => {
          if (Number(entry.value) === 0) return null;
          return (
            <div
              key={`item-${index}`}
              className="flex justify-between gap-4 py-0.5"
            >
              <span
                style={{ color: entry.color || entry.fill }}
                className="font-bold"
              >
                {entry.name}:
              </span>
              <span className="font-mono font-black">{entry.value} ห่อ</span>
            </div>
          );
        })}
      </div>
    );
  }
  return null;
};

// 🎯 Custom Tooltip กราฟที่ 2
const CustomFunnelTooltip = ({ active, payload, label }: any) => {
  if (active && payload && payload.length) {
    const name = payload[0].name || label;
    return (
      <div className="bg-slate-900/95 text-white p-3 rounded-xl shadow-2xl border border-slate-700 text-xs z-50 backdrop-blur-md">
        <p className="font-black text-amber-400 mb-1 border-b border-slate-700 pb-1">
          {name}
        </p>
        {payload.map((entry: any, index: number) => (
          <div
            key={`item-${index}`}
            className="flex justify-between gap-4 py-0.5"
          >
            <span
              style={{ color: entry.color || entry.fill }}
              className="font-bold"
            >
              {entry.name}:
            </span>
            <span className="font-mono font-black">{entry.value} คน</span>
          </div>
        ))}
      </div>
    );
  }
  return null;
};

export default function CustomerReportPortal() {
  const router = useRouter();
  const [reportData, setReportData] = useState<any[]>([]);
  const [attendanceWages, setAttendanceWages] = useState<any[]>([]);
  const [promotions, setPromotions] = useState<any[]>([]);
  const [filteredData, setFilteredData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [reportProducts, setReportProducts] = useState<any[]>([]);
  const [giftReceipts, setGiftReceipts] = useState<any[]>([]);
  const [giftStoreNames, setGiftStoreNames] = useState<Record<string, string>>(
    {},
  );

  const campaignGiftInventory = useMemo(() => {
    const rows = new Map<string, any>();
    const storeNames = new Map(
      reportData.map((report) => [
        String(report.storeCode || report.store_code || ""),
        report.storeName || report.store_name || "",
      ]),
    );
    for (const promotion of promotions.filter(
      (item) => item.track_gift_inventory,
    )) {
      const storeCodes = new Set<string>();
      giftReceipts
        .filter(
          (receipt) => String(receipt.promotion_id) === String(promotion.id),
        )
        .forEach((receipt) => storeCodes.add(String(receipt.store_code || "")));
      reportData
        .filter(
          (report) => String(report.promotion_id) === String(promotion.id),
        )
        .forEach((report) => storeCodes.add(String(report.store_code || "")));

      for (const gift of promotion.gift_items || []) {
        for (const storeCode of storeCodes) {
          if (!storeCode) continue;
          const key = `${promotion.id}:${gift.key}:${storeCode}`;
          rows.set(key, {
            key,
            campaign: promotion.campaign_title || promotion.title || "แคมเปญ",
            giftName: gift.name,
            sourceType: gift.source_type,
            storeCode,
            storeName:
              storeNames.get(storeCode) ||
              giftStoreNames[storeCode] ||
              storeCode,
            received: 0,
            given: 0,
            receiptHistory: [],
          });
        }
      }
    }

    for (const receipt of giftReceipts) {
      const key = `${receipt.promotion_id}:${receipt.gift_key}:${receipt.store_code}`;
      const row = rows.get(key);
      if (row) {
        row.received += Number(receipt.quantity || 0);
        row.receiptHistory.push({
          receivedDate: receipt.received_date,
          quantity: Number(receipt.quantity || 0),
        });
      }
    }
    for (const report of reportData) {
      const quantities = report.promotion_gift_given || {};
      for (const [giftKey, quantity] of Object.entries(quantities)) {
        const key = `${report.promotion_id}:${giftKey}:${report.store_code}`;
        const row = rows.get(key);
        if (row) row.given += Number(quantity || 0);
      }
    }

    return Array.from(rows.values()).map((row) => ({
      ...row,
      remaining: Math.max(0, row.received - row.given),
    }));
  }, [promotions, reportData, giftReceipts, giftStoreNames]);

  const fetchProductsData = async () => {
    const { data, error } = await supabase
      .from("products") // หรือชื่อตารางสินค้าของคุณ
      .select("*")
      .eq("is_active", true);

    if (!error && data) {
      // แปลงข้อมูลให้อยู่ในโครงสร้างที่รองรับการแสดงผล
      return data.map((item, index) => ({
        barcode: item.barcode,
        skuCode: item.sku_code || "",
        category: item.category || "ไม่ระบุ",
        companyType: item.company_type || "Company",
        label: item.descriptions || item.name || item.barcode,
        shortLabel:
          item.short_name || item.descriptions || item.name || item.barcode,
        bgClass: "bg-slate-100 min-w-[180px] max-w-[300px]",
        color: item.color || undefined,
        gradStart: item.grad_start || undefined,
        gradEnd: item.grad_end || undefined,
        price: Number(item.default_price ?? item.price ?? 0),
      }));
    }
    return [];
  };

  const activeReportProducts = useMemo(() => {
    const catalogByBarcode = new Map<string, any>();
    reportProducts.forEach((product) => {
      const barcode = String(product.barcode || "").trim();
      if (barcode) catalogByBarcode.set(barcode, product);
    });

    const observedProducts = new Map<string, any>();
    filteredData.forEach((row) => {
      const productRows =
        row.products || row.pg_daily_report_products || row.items;
      if (Array.isArray(productRows) && productRows.length > 0) {
        productRows.forEach((product: any) => {
          const barcode = String(product?.barcode || "").trim();
          if (
            !barcode ||
            String(product?.item_scope || "OUR").toUpperCase() === "COMPETITOR"
          ) {
            return;
          }
          observedProducts.set(barcode, {
            barcode,
            label: product.descriptions || barcode,
            shortLabel: product.descriptions || barcode,
          });
        });
        return;
      }

      [
        ["8858678423339", "stock_before_green90", "sales_qty_green90"],
        ["8858678423681", "stock_before_blue90", "sales_qty_blue90"],
        ["8858678422875", "stock_before_orange100", "sales_qty_orange100"],
      ].forEach(([barcode, stockField, salesField]) => {
        if (row[stockField] == null && row[salesField] == null) return;
        observedProducts.set(barcode, { barcode });
      });
    });

    return Array.from(observedProducts.values())
      .map((observed, index) => {
        const catalogProduct = catalogByBarcode.get(observed.barcode);
        const legacyProduct = REPORT_PRODUCTS.find(
          (product) => product.barcode === observed.barcode,
        );
        const product = {
          ...legacyProduct,
          ...observed,
          ...catalogProduct,
          barcode: observed.barcode,
        };
        const generatedPalette = getProductChartPalette(observed.barcode);
        return {
          ...product,
          key: product.skuCode || product.barcode,
          label:
            product.label ||
            product.descriptions ||
            product.name ||
            product.barcode,
          shortLabel:
            product.shortLabel ||
            product.short_name ||
            product.label ||
            product.barcode,
          bgClass: product.bgClass || "bg-slate-100 min-w-[180px]",
          color:
            legacyProduct?.color || product.color || generatedPalette.color,
          gradStart:
            legacyProduct?.gradStart ||
            product.gradStart ||
            generatedPalette.gradStart,
          gradEnd:
            legacyProduct?.gradEnd ||
            product.gradEnd ||
            generatedPalette.gradEnd,
        };
      })
      .sort((a, b) => a.key.localeCompare(b.key, "th"));
  }, [filteredData, reportProducts]);

  const activeCampaignCompetitors = useMemo(() => {
    const catalogByBarcode = new Map(
      reportProducts.map((product) => [String(product.barcode), product]),
    );
    const observed = new Map<string, any>();
    filteredData.forEach((row) => {
      const productRows =
        row.products || row.pg_daily_report_products || row.items;
      if (!Array.isArray(productRows)) return;
      productRows.forEach((product: any) => {
        if (String(product.item_scope || "").toUpperCase() !== "COMPETITOR") {
          return;
        }
        const barcode = String(product.barcode || "").trim();
        if (!barcode) return;
        const catalog = catalogByBarcode.get(barcode);
        observed.set(barcode, {
          key: `campaign_${barcode}`,
          barcode,
          skuCode: catalog?.skuCode || barcode,
          label:
            product.descriptions ||
            catalog?.label ||
            catalog?.shortLabel ||
            barcode,
        });
      });
    });
    return Array.from(observed.values()).sort((a, b) =>
      a.skuCode.localeCompare(b.skuCode, "th"),
    );
  }, [filteredData, reportProducts]);

  const displayedCompetitorItems = useMemo(
    () => [
      ...COMPETITOR_ITEMS.map((item) => ({
        ...item,
        source: "legacy" as const,
      })),
      ...activeCampaignCompetitors.map((item) => ({
        key: item.key,
        label: item.label,
        source: "campaign" as const,
        barcode: item.barcode,
        bgClass: "bg-rose-50 min-w-[180px] max-w-[300px]",
      })),
    ],
    [activeCampaignCompetitors],
  );

  const activePriceChartSeries = useMemo(() => {
    const configuredOwnBarcodes = new Set(
      PRICE_CHART_SERIES.filter((series) => series.type === "our").map(
        (series) => series.sourceKey,
      ),
    );
    const allSeries = [
      ...PRICE_CHART_SERIES,
      ...activeReportProducts
        .filter((product) => !configuredOwnBarcodes.has(product.barcode))
        .map((product) => ({
          dataKey: `our_${product.barcode}`,
          name: `${product.shortLabel} (เรา)`,
          color: product.color,
          type: "our" as const,
          sourceKey: product.barcode,
        })),
      ...activeCampaignCompetitors.map((product) => ({
        dataKey: product.key,
        name: `${product.label} (คู่แข่ง)`,
        color: getProductChartPalette(product.barcode).color,
        type: "campaign_competitor" as const,
        sourceKey: product.barcode,
      })),
    ];
    const availableSeries = allSeries.filter((series) =>
      filteredData.some((row) => {
        const accountName = getAccountName(
          row.storeName,
          row.storeCode,
          row.account,
        );
        const price =
          series.type === "our"
            ? Number(
                getProductInfo(row, series.sourceKey, accountName === "Big C")
                  .priceOur,
              )
            : series.type === "campaign_competitor"
              ? Number(getCampaignCompetitorPrice(row, series.sourceKey))
              : Number(getCompetitorVal(row, series.sourceKey));
        return Number.isFinite(price) && price > 0;
      }),
    );
    return availableSeries;
  }, [activeReportProducts, activeCampaignCompetitors, filteredData]);

  const flexibleChartRows = useMemo(() => {
    const toMetricValue = (value: unknown) => {
      if (
        value === null ||
        value === undefined ||
        value === "" ||
        value === "-"
      ) {
        return null;
      }
      const number = Number(value);
      return Number.isFinite(number) ? number : null;
    };

    return filteredData.flatMap((row, rowIndex) => {
      const account = getAccountName(row.storeName, row.storeCode, row.account);
      const productRows =
        row.products || row.pg_daily_report_products || row.items;
      const rowProducts =
        Array.isArray(productRows) && productRows.length > 0
          ? productRows
          : activeReportProducts.map((product) => ({
              barcode: product.barcode,
            }));

      return rowProducts.flatMap((rowProduct: any): any[] => {
        const barcode = String(rowProduct?.barcode || "").trim();
        const isCompetitor =
          String(rowProduct?.item_scope || "").toUpperCase() === "COMPETITOR";
        if (isCompetitor) {
          const catalog = reportProducts.find(
            (item) => String(item.barcode || "").trim() === barcode,
          );
          const quantity = toMetricValue(
            rowProduct.sales_qty ?? rowProduct.salesQty,
          );
          const unitPrice = toMetricValue(
            rowProduct.competitor_price ?? rowProduct.competitorPrice,
          );
          const label =
            rowProduct.descriptions ||
            catalog?.label ||
            catalog?.shortLabel ||
            barcode;
          if (!barcode) return [];

          return [
            {
              reportKey: String(row.id ?? `report-${rowIndex}`),
              date: row.reportDate || "ไม่ระบุวันที่",
              account,
              store: row.storeName || row.storeCode || "ไม่ระบุสาข",
              user: row.userName || row.userId || "ไม่ระบุพนักงาน",
              category: catalog?.category || "ไม่ระบุ",
              itemType: "คู่แข่ง",
              itemTypeColor: "#e11d48",
              skuCode: catalog?.skuCode || label,
              skuColor: getProductChartPalette(barcode).color,
              salesQty: quantity,
              salesAmount: null,
              unitPrice: unitPrice !== null && unitPrice > 0 ? unitPrice : null,
              stockBefore: null,
              stockAfter: null,
            },
          ];
        }

        const product = activeReportProducts.find(
          (item) => item.barcode === barcode,
        );
        if (!product) return [];

        const info = getProductInfo(row, barcode, account === "Big C");
        const quantity = toMetricValue(info.salesQty);
        const rawUnitPrice = toMetricValue(info.priceOur);
        const unitPrice =
          rawUnitPrice !== null && rawUnitPrice > 0 ? rawUnitPrice : null;
        return [
          {
            reportKey: String(row.id ?? `report-${rowIndex}`),
            date: row.reportDate || "ไม่ระบุวันที่",
            account,
            store: row.storeName || row.storeCode || "ไม่ระบุสาขา",
            user: row.userName || row.userId || "ไม่ระบุพนักงาน",
            category: product.category || "ไม่ระบุ",
            itemType: "สินค้าเรา",
            itemTypeColor: "#2563eb",
            skuCode: product.key,
            skuColor: product.color,
            salesQty: quantity,
            salesAmount:
              quantity !== null && unitPrice !== null
                ? quantity * unitPrice
                : null,
            unitPrice,
            stockBefore: toMetricValue(info.stockBefore),
            stockAfter: toMetricValue(info.stockAfter),
            traffic: toMetricValue(row.traffic),
            approach: toMetricValue(row.approach),
            closedSales: toMetricValue(row.closedSales),
          },
        ];
      });
    });
  }, [filteredData, activeReportProducts, reportProducts]);

  const [currentTime, setCurrentTime] = useState<string>("");

  // Filter States
  const [selectedAccount, setSelectedAccount] = useState<string>("ALL");
  const [selectedStore, setSelectedStore] = useState<string>("ALL");
  const [selectedUser, setSelectedUser] = useState<string>("ALL");
  const [selectedPromotion, setSelectedPromotion] = useState<string>("ALL");
  const [startDate, setStartDate] = useState<string>("");
  const [endDate, setEndDate] = useState<string>("");

  const comparisonChartRows = useMemo(() => {
    if (startDate || endDate || flexibleChartRows.length === 0) {
      return flexibleChartRows;
    }
    const latestDate = filteredData
      .map((row) => String(row.reportDate || ""))
      .filter(Boolean)
      .sort()
      .at(-1);
    return latestDate
      ? flexibleChartRows.filter((row) => row.date === latestDate)
      : flexibleChartRows;
  }, [endDate, filteredData, flexibleChartRows, startDate]);

  // Modal State
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [savingAdmin, setSavingAdmin] = useState(false);
  const [selectedAdminProductBarcode, setSelectedAdminProductBarcode] =
    useState("");

  const [photoFiles, setPhotoFiles] = useState<{
    staffHolding: string[];
    customerBasket: string[];
    atmosphere: string[];
    product: string[];
    shelf: string[];
    stockScanner: string[];
  }>({
    staffHolding: [],
    customerBasket: [],
    atmosphere: [],
    product: [],
    shelf: [],
    stockScanner: [],
  });

  const [editForm, setEditForm] = useState<any>({
    id: null,
    reportDate: new Date().toISOString().split("T")[0],
    userId: "",
    storeCode: "",
    promotionId: "",
    promotionGiftGiven: {},
    promotionGiftReceivedQuantities: {},
    promotionGiftReceivedDate: new Date().toISOString().split("T")[0],
    traffic: 0,
    approach: 0,
    closedSales: 0,
    priceGreen: 150,
    stockBeforeGreen: 0,
    salesGreen: 0,
    stockAfterGreen: 0,
    priceBlue: 142,
    stockBeforeBlue: 0,
    salesBlue: 0,
    stockAfterBlue: 0,
    priceOrange: 100,
    stockBeforeOrange: 0,
    salesOrange: 0,
    stockAfterOrange: 0,
    compCellox: 0,
    compKleenex: 0,
    compPaseo: 0,
    competitorPrices: {},
    feedback: "",
    competitorPromo: "",
    remark: "",
  });
  const [adminStoreOptions, setAdminStoreOptions] = useState<
    Array<[string, string]>
  >([]);
  const [loadingAdminStores, setLoadingAdminStores] = useState(false);

  useEffect(() => {
    if (!isAdmin || !isEditModalOpen || !editForm.userId) {
      setAdminStoreOptions([]);
      setLoadingAdminStores(false);
      return;
    }

    let isCurrent = true;
    const selectedUserId = String(editForm.userId);
    setAdminStoreOptions([]);
    setLoadingAdminStores(true);

    getCustomerPortalAdminStoresByUserAction(Number(selectedUserId))
      .then((result) => {
        if (!isCurrent) return;
        if (!result.success) {
          throw new Error(result.message);
        }

        const options: Array<[string, string]> = result.stores.map((store) => [
          String(store.store_code),
          String(store.store_name || store.store_code),
        ]);
        setAdminStoreOptions(options);
        setEditForm((current: any) => {
          if (String(current.userId) !== selectedUserId) return current;
          const currentStoreCode = String(current.storeCode || "");
          const storeIsAssigned = options.some(
            ([code]) => code === currentStoreCode,
          );
          return {
            ...current,
            storeCode:
              currentStoreCode && (storeIsAssigned || current.id)
                ? currentStoreCode
                : options[0]?.[0] || "",
          };
        });
      })
      .catch((error: any) => {
        if (!isCurrent) return;
        console.error("Customer portal admin stores load error:", error);
        Swal.fire(
          "โหลดร้านค้าไม่สำเร็จ",
          error.message || "กรุณาลองใหม่อีกครั้ง",
          "error",
        );
      })
      .finally(() => {
        if (isCurrent) setLoadingAdminStores(false);
      });

    return () => {
      isCurrent = false;
    };
  }, [editForm.userId, isAdmin, isEditModalOpen]);

  const selectedEditPromotion = promotions.find(
    (promotion) => String(promotion.id) === String(editForm.promotionId),
  );
  const competitorItemsByBarcode = new Map<string, CompetitorItem>();
  for (const item of selectedEditPromotion?.items || []) {
    if (String(item.item_scope || "").toUpperCase() !== "COMPETITOR") continue;
    const barcode = String(
      item.products?.barcode || item.barcode || item.product_code || "",
    ).trim();
    if (!barcode) continue;
    competitorItemsByBarcode.set(barcode, {
      key: barcode,
      label:
        item.products?.descriptions ||
        item.product_name ||
        item.label ||
        barcode,
    });
  }
  const selectedEditCompetitorItems = Array.from(
    competitorItemsByBarcode.values(),
  );
  const adminBaseProducts = editForm.id ? activeReportProducts : [];
  const adminEditProducts = [
    ...adminBaseProducts,
    ...(Array.isArray(editForm.products) ? editForm.products : [])
      .filter(
        (product: any) =>
          String(product.item_scope || "OUR").toUpperCase() !== "COMPETITOR",
      )
      .filter(
        (product: any) =>
          !adminBaseProducts.some(
            (activeProduct) =>
              String(activeProduct.barcode).trim() ===
              String(product.barcode || "").trim(),
          ),
      )
      .map((product: any) => {
        const catalogProduct = reportProducts.find(
          (item) =>
            String(item.barcode).trim() ===
            String(product.barcode || "").trim(),
        );
        return {
          ...catalogProduct,
          ...product,
          barcode: String(product.barcode || "").trim(),
          label:
            product.descriptions || catalogProduct?.label || product.barcode,
        };
      }),
  ];
  const availableAdminProducts = reportProducts
    .filter(
      (product) =>
        product.barcode &&
        String(product.companyType || "Company").toLowerCase() !==
          "competitor" &&
        !(editForm.products || []).some(
          (existing: any) =>
            String(existing.barcode || "").trim() ===
            String(product.barcode).trim(),
        ),
    )
    .sort((left, right) => left.label.localeCompare(right.label, "th"));

  const handleAddAdminProduct = () => {
    const product = availableAdminProducts.find(
      (item) => String(item.barcode) === selectedAdminProductBarcode,
    );
    if (!product) return;

    setEditForm((current: any) => ({
      ...current,
      products: [
        ...(Array.isArray(current.products) ? current.products : []),
        {
          barcode: product.barcode,
          descriptions: product.label,
          item_scope: "OUR",
          price_our: product.price || 0,
          stock_before: 0,
          sales_qty: 0,
          stock_after: 0,
        },
      ],
    }));
    setSelectedAdminProductBarcode("");
  };

  useEffect(() => {
    let isCurrent = true;
    getCustomerPortalAdminAccess()
      .then((hasAdminAccess) => {
        if (isCurrent) setIsAdmin(hasAdminAccess);
      })
      .catch(() => {
        if (isCurrent) setIsAdmin(false);
      });

    return () => {
      isCurrent = false;
    };
  }, []);

  useEffect(() => {
    const updateClock = () => {
      const now = new Date();
      setCurrentTime(
        now.toLocaleString("th-TH", {
          timeZone: "Asia/Bangkok",
          year: "numeric",
          month: "short",
          day: "numeric",
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: false,
        }),
      );
    };
    updateClock();
    const timer = setInterval(updateClock, 1000);
    return () => clearInterval(timer);
  }, []);

  const [salarySummaryData, setSalarySummaryData] = useState<any[]>([]);

  const loadPortalData = async () => {
    setLoading(true);
    try {
      const res = await getCustomerFullActivityReport();
      if (!res.success) {
        throw new Error(res.message || "ไม่สามารถโหลดรายงานกิจกรรมได้");
      }

      const normalizedRows = withPackTotals(res.data || []);
      setReportData(normalizedRows);
      setFilteredData(normalizedRows);
      setAttendanceWages((res as any).attendanceWages || []);
      setPromotions(res.promotions || []);
      const receiptRes = await getPromotionGiftReceiptsAction();
      if (receiptRes.success) {
        setGiftReceipts(receiptRes.data);
        setGiftStoreNames(receiptRes.storeNames);
      }
    } catch (error: any) {
      console.error("Customer portal data load error:", error);
      Swal.fire(
        "โหลดข้อมูลไม่สำเร็จ",
        error.message || "กรุณาเข้าสู่ระบบใหม่ด้วยบัญชีผู้ดูแลระบบ",
        "error",
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPortalData();
  }, []);

  const handlePortalLogout = async () => {
    const result = await handleLogout();
    if (!result.success) {
      Swal.fire("ออกจากระบบไม่สำเร็จ", result.message, "error");
      return;
    }
    router.replace("/login?next=%2Fcustomer-portal");
    router.refresh();
  };

  useEffect(() => {
    if (!isAdmin) {
      setSalarySummaryData([]);
      return;
    }

    const selectedPromo = promotions.find(
      (promotion) => String(promotion.id) === String(selectedPromotion),
    );
    const promoStartDate = selectedPromo?.start_date?.split("T")[0] || "";
    const promoEndDate = selectedPromo?.end_date?.split("T")[0] || "";
    const startDates = [startDate, promoStartDate].filter(Boolean).sort();
    const endDates = [endDate, promoEndDate].filter(Boolean).sort();
    const effectiveStartDate = startDates[startDates.length - 1];
    const effectiveEndDate = endDates[0];

    if (
      effectiveStartDate &&
      effectiveEndDate &&
      effectiveStartDate > effectiveEndDate
    ) {
      setSalarySummaryData([]);
      return;
    }

    const matchingReports = reportData.filter((item) => {
      const reportDate = String(item.reportDate || "").slice(0, 10);
      return (
        (selectedAccount === "ALL" ||
          getAccountName(item.storeName, item.storeCode, item.account) ===
            selectedAccount) &&
        (selectedStore === "ALL" ||
          String(item.storeCode).trim() === String(selectedStore).trim()) &&
        (selectedPromotion === "ALL" ||
          String(item.promotion_id ?? item.promotionId ?? "") ===
            String(selectedPromotion)) &&
        (!effectiveStartDate || reportDate >= effectiveStartDate) &&
        (!effectiveEndDate || reportDate <= effectiveEndDate)
      );
    });
    const storeCodes =
      selectedStore !== "ALL"
        ? [String(selectedStore).trim()]
        : selectedAccount !== "ALL"
          ? Array.from(
              new Set(
                matchingReports
                  .map((item) => String(item.storeCode || "").trim())
                  .filter(Boolean),
              ),
            )
          : undefined;
    if (selectedAccount !== "ALL" && !storeCodes?.length) {
      setSalarySummaryData([]);
      return;
    }

    let active = true;
    getAdminSalarySummaryReportAction({
      startDate: effectiveStartDate,
      endDate: effectiveEndDate,
      storeCodes,
      promotionId: selectedPromotion === "ALL" ? undefined : selectedPromotion,
    }).then((result) => {
      if (!active) return;
      setSalarySummaryData(result.success ? result.data || [] : []);
    });

    return () => {
      active = false;
    };
  }, [
    isAdmin,
    startDate,
    endDate,
    selectedAccount,
    selectedStore,
    selectedPromotion,
    promotions,
    reportData,
  ]);

  // 🔍 กรองข้อมูลตาม Account, สาขา, พนักงาน, รอบโปรโมชั่น และวันที่
  useEffect(() => {
    let result = [...reportData];

    if (selectedAccount !== "ALL") {
      result = result.filter(
        (item) =>
          getAccountName(item.storeName, item.storeCode, item.account) ===
          selectedAccount,
      );
    }

    if (selectedStore !== "ALL") {
      result = result.filter(
        (item) =>
          String(item.storeCode).trim() === String(selectedStore).trim(),
      );
    }

    if (selectedUser !== "ALL") {
      result = result.filter(
        (item) => String(item.userId).trim() === String(selectedUser).trim(),
      );
    }

    // 🏷️ กรองตามรอบโปรโมชั่น
    if (selectedPromotion !== "ALL") {
      result = result.filter(
        (item) =>
          String(item.promotion_id ?? item.promotionId ?? "") ===
          String(selectedPromotion),
      );
    }

    if (startDate) {
      result = result.filter((item) => item.reportDate >= startDate);
    }

    if (endDate) {
      result = result.filter((item) => item.reportDate <= endDate);
    }

    setFilteredData(result);
  }, [
    selectedAccount,
    selectedStore,
    selectedUser,
    selectedPromotion,
    startDate,
    endDate,
    reportData,
    promotions,
  ]);

  const selectedCampaign = promotions.find(
    (promotion) => String(promotion.id) === selectedPromotion,
  );
  const campaignStartDate = String(selectedCampaign?.start_date || "").slice(
    0,
    10,
  );
  const campaignEndDate = String(selectedCampaign?.end_date || "").slice(0, 10);

  const campaignReports = useMemo(
    () =>
      selectedPromotion === "ALL"
        ? reportData
        : reportData.filter(
            (item) =>
              String(item.promotion_id ?? item.promotionId ?? "") ===
              selectedPromotion,
          ),
    [reportData, selectedPromotion],
  );

  const accountOptions = useMemo(() => {
    if (
      ["ACCOUNT", "COMPANY_TAG"].includes(
        selectedCampaign?.target_type || "",
      ) &&
      selectedCampaign.target_value
    ) {
      return [getAccountName("", "", String(selectedCampaign.target_value))];
    }
    return Array.from(
      new Set(
        campaignReports.map((item) =>
          getAccountName(item.storeName, item.storeCode, item.account),
        ),
      ),
    );
  }, [campaignReports, selectedCampaign]);

  const allStoreOptions = useMemo(() => {
    return Array.from(
      new Map(
        reportData.map((item) => [item.storeCode, item.storeName]),
      ).entries(),
    );
  }, [reportData]);

  const allUserOptions = useMemo(() => {
    return Array.from(
      new Map(reportData.map((item) => [item.userId, item.userName])).entries(),
    );
  }, [reportData]);

  const accountReports = useMemo(
    () =>
      campaignReports.filter(
        (item) =>
          selectedAccount === "ALL" ||
          getAccountName(item.storeName, item.storeCode, item.account) ===
            selectedAccount,
      ),
    [campaignReports, selectedAccount],
  );
  const storeOptions = useMemo(
    () =>
      Array.from(
        new Map(
          accountReports.map((item) => [item.storeCode, item.storeName]),
        ).entries(),
      ),
    [accountReports],
  );
  const userOptions = useMemo(
    () =>
      Array.from(
        new Map(
          accountReports
            .filter(
              (item) =>
                selectedStore === "ALL" ||
                String(item.storeCode) === selectedStore,
            )
            .map((item) => [item.userId, item.userName]),
        ).entries(),
      ),
    [accountReports, selectedStore],
  );

  // 📊 ประมวลผลข้อมูลสำหรับ กราฟที่ 1 (ยอดขายครบทุก 10 SKU) และ กราฟที่ 2 (Funnel)
  const chart1And2Data = useMemo(() => {
    if (!filteredData || filteredData.length === 0) return [];

    if (selectedStore === "ALL") {
      const map = new Map<string, any>();
      filteredData.forEach((row) => {
        const acc = getAccountName(row.storeName, row.storeCode, row.account);
        const isBigC = acc === "Big C";

        if (!map.has(acc)) {
          const initObj: any = {
            displayName: acc,
            traffic: 0,
            approach: 0,
            closedSales: 0,
          };
          activeReportProducts.forEach((p) => {
            initObj[`sales_${p.barcode}`] = 0;
          });
          map.set(acc, initObj);
        }

        const item = map.get(acc);
        item.traffic += Number(row.traffic || 0);
        item.approach += Number(row.approach || 0);
        item.closedSales += Number(row.closedSales || 0);

        activeReportProducts.forEach((prod) => {
          const info = getProductInfo(row, prod.barcode, isBigC);
          if (typeof info.salesQty === "number" && !isNaN(info.salesQty)) {
            item[`sales_${prod.barcode}`] += info.salesQty;
          }
        });
      });
      return Array.from(map.values());
    } else {
      const map = new Map<string, any>();
      filteredData.forEach((row) => {
        const dateKey = row.reportDate || "ไม่ระบุวัน";
        const accountName = getAccountName(
          row.storeName,
          row.storeCode,
          row.account,
        );
        const isBigC = accountName === "Big C";

        if (!map.has(dateKey)) {
          const initObj: any = {
            displayName: dateKey,
            traffic: 0,
            approach: 0,
            closedSales: 0,
          };
          activeReportProducts.forEach((p) => {
            initObj[`sales_${p.barcode}`] = 0;
          });
          map.set(dateKey, initObj);
        }

        const item = map.get(dateKey);
        item.traffic += Number(row.traffic || 0);
        item.approach += Number(row.approach || 0);
        item.closedSales += Number(row.closedSales || 0);

        activeReportProducts.forEach((prod) => {
          const info = getProductInfo(row, prod.barcode, isBigC);
          if (typeof info.salesQty === "number" && !isNaN(info.salesQty)) {
            item[`sales_${prod.barcode}`] += info.salesQty;
          }
        });
      });
      return Array.from(map.values()).sort((a, b) =>
        a.displayName.localeCompare(b.displayName),
      );
    }
  }, [filteredData, selectedStore, activeReportProducts]);

  const chart1TopProducts = useMemo(
    () =>
      activeReportProducts
        .map((product) => {
          let total = 0;
          let observations = 0;
          filteredData.forEach((row) => {
            const accountName = getAccountName(
              row.storeName,
              row.storeCode,
              row.account,
            );
            const quantity = Number(
              getProductInfo(row, product.barcode, accountName === "Big C")
                .salesQty,
            );
            if (Number.isFinite(quantity)) {
              total += quantity;
              observations += 1;
            }
          });
          return {
            ...product,
            average: observations ? total / observations : 0,
          };
        })
        .sort((a, b) => b.average - a.average)
        .slice(0, 5),
    [activeReportProducts, filteredData],
  );

  // 📊 ประมวลผลราคาของสินค้าและคู่แข่งแยกเป็นรายวันและราย SKU
  const chart3Data = useMemo(() => {
    if (!filteredData || filteredData.length === 0) return [];

    const dateMap = new Map<string, any>();
    filteredData.forEach((row) => {
      if (!row.reportDate) return;

      if (!dateMap.has(row.reportDate)) {
        const daily: any = { date: row.reportDate };
        activePriceChartSeries.forEach((series) => {
          daily[`${series.dataKey}_total`] = 0;
          daily[`${series.dataKey}_count`] = 0;
        });
        dateMap.set(row.reportDate, daily);
      }

      const daily = dateMap.get(row.reportDate);
      const accountName = getAccountName(
        row.storeName,
        row.storeCode,
        row.account,
      );
      activePriceChartSeries.forEach((series) => {
        const price =
          series.type === "our"
            ? Number(
                getProductInfo(row, series.sourceKey, accountName === "Big C")
                  .priceOur,
              )
            : series.type === "campaign_competitor"
              ? Number(getCampaignCompetitorPrice(row, series.sourceKey))
              : Number(getCompetitorVal(row, series.sourceKey));
        if (Number.isFinite(price) && price > 0) {
          daily[`${series.dataKey}_total`] += price;
          daily[`${series.dataKey}_count`] += 1;
        }
      });
    });

    return Array.from(dateMap.values())
      .map((daily) => {
        const result: any = { date: daily.date };
        activePriceChartSeries.forEach((series) => {
          const count = daily[`${series.dataKey}_count`];
          result[series.dataKey] =
            count > 0
              ? Number((daily[`${series.dataKey}_total`] / count).toFixed(2))
              : null;
        });
        return result;
      })
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [filteredData, activePriceChartSeries]);

  const topPriceChartSeries = useMemo(
    () =>
      activePriceChartSeries
        .map((series) => {
          const values = chart3Data
            .map((day) => Number(day[series.dataKey]))
            .filter((value) => Number.isFinite(value) && value > 0);
          return {
            ...series,
            average: values.length
              ? values.reduce((sum, value) => sum + value, 0) / values.length
              : 0,
          };
        })
        .sort((a, b) => b.average - a.average)
        .slice(0, 5),
    [activePriceChartSeries, chart3Data],
  );

  const chart2Data = useMemo(() => {
    const totals = chart1And2Data.reduce(
      (sum, row) => ({
        traffic: sum.traffic + Number(row.traffic || 0),
        approach: sum.approach + Number(row.approach || 0),
        closedSales: sum.closedSales + Number(row.closedSales || 0),
      }),
      { traffic: 0, approach: 0, closedSales: 0 },
    );

    return [
      {
        name: "Traffic",
        value: totals.traffic,
        fill: "#64748b",
        depthFill: "#334155",
      },
      {
        name: "Approach",
        value: totals.approach,
        fill: "#2563eb",
        depthFill: "#1e40af",
      },
      {
        name: "Closed Sales",
        value: totals.closedSales,
        fill: "#059669",
        depthFill: "#047857",
      },
    ].filter((item) => item.value > 0);
  }, [chart1And2Data]);

  const chart4Data = useMemo(() => {
    if (!filteredData || filteredData.length === 0) return [];

    const dateMap = new Map<string, any>();

    filteredData.forEach((row) => {
      const dateKey = row.reportDate || "ไม่ระบุวัน";
      if (!dateMap.has(dateKey)) {
        const init: any = { date: dateKey };
        activeReportProducts.forEach((prod) => {
          init[`sales_${prod.barcode}`] = 0;
        });
        dateMap.set(dateKey, init);
      }

      const current = dateMap.get(dateKey);
      const acc = getAccountName(row.storeName, row.storeCode, row.account);
      const isBigC = acc === "Big C";

      activeReportProducts.forEach((prod) => {
        const info = getProductInfo(row, prod.barcode, isBigC);
        if (typeof info.salesQty === "number" && !isNaN(info.salesQty)) {
          current[`sales_${prod.barcode}`] += info.salesQty;
        }
      });
    });

    return Array.from(dateMap.values()).sort((a, b) =>
      a.date.localeCompare(b.date),
    );
  }, [filteredData, activeReportProducts]);

  const topTrendProducts = useMemo(
    () =>
      activeReportProducts
        .map((product) => ({
          ...product,
          total: chart4Data.reduce(
            (sum, day) => sum + Number(day[`sales_${product.barcode}`] || 0),
            0,
          ),
        }))
        .sort((a, b) => b.total - a.total)
        .slice(0, 5),
    [activeReportProducts, chart4Data],
  );

  const salesAlertSummary = useMemo(() => {
    const productTotals = new Map<
      string,
      { product: ReportProduct; total: number; observations: number }
    >(
      activeReportProducts.map((product) => [
        product.barcode,
        { product, total: 0, observations: 0 },
      ]),
    );
    const storeTotals = new Map<string, { name: string; total: number }>();
    let lowStockCount = 0;
    const lowStockItems: Array<{
      product: ReportProduct;
      stockAfter: number;
      storeName: string;
      reportDate: string;
    }> = [];

    filteredData.forEach((row) => {
      const accountName = getAccountName(
        row.storeName,
        row.storeCode,
        row.account,
      );
      const storeCode = String(
        row.storeCode || row.storeName || "ไม่ระบุสาข",
      ).trim();
      if (!storeTotals.has(storeCode)) {
        storeTotals.set(storeCode, {
          name: row.storeName || storeCode,
          total: 0,
        });
      }

      activeReportProducts.forEach((product) => {
        const info = getProductInfo(
          row,
          product.barcode,
          accountName === "Big C",
        );
        const productTotal = productTotals.get(product.barcode)!;

        if (
          typeof info.salesQty === "number" &&
          Number.isFinite(info.salesQty)
        ) {
          productTotal.total += info.salesQty;
          productTotal.observations += 1;
          storeTotals.get(storeCode)!.total += info.salesQty;
        }

        if (
          typeof info.stockAfter === "number" &&
          Number.isFinite(info.stockAfter) &&
          info.stockAfter < 3
        ) {
          lowStockCount += 1;
          lowStockItems.push({
            product,
            stockAfter: info.stockAfter,
            storeName: row.storeName || storeCode,
            reportDate: row.reportDate || "ไม่ระบุวันที่",
          });
        }
      });
    });

    const rankedProducts = Array.from(productTotals.values())
      .filter((item) => item.observations > 0)
      .sort((a, b) => b.total - a.total);
    const rankedStores = Array.from(storeTotals.values()).sort(
      (a, b) => b.total - a.total,
    );

    return {
      lowStockCount,
      lowStockItems,
      highestProduct: rankedProducts[0] || null,
      lowestProduct: rankedProducts[rankedProducts.length - 1] || null,
      highestStore: rankedStores[0] || null,
      lowestStore: rankedStores[rankedStores.length - 1] || null,
    };
  }, [filteredData, activeReportProducts]);

  const handleViewImage = (url: string, label: string) => {
    Swal.fire({
      title: label || "รูปภาพกิจกรรม PG หน้าร้าน",
      imageUrl: url,
      imageAlt: label || "Activity Photo",
      imageWidth: 600,
      imageHeight: "auto",
      confirmButtonColor: "#1e3a8a",
      confirmButtonText: "ปิดหน้าต่าง",
      customClass: {
        popup: "rounded-2xl",
        image: "rounded-xl shadow-md",
      },
    });
  };

  const categorizePhotos = (activityPhotos: any[], row?: any) => {
    const normalizedPhotos = Array.isArray(activityPhotos)
      ? activityPhotos
      : [];
    const productRows = Array.isArray(row?.pg_daily_report_products)
      ? row.pg_daily_report_products
      : Array.isArray(row?.products)
        ? row.products
        : [];

    const productPhotoEntries: any[] = [];
    const competitorEntries = {
      competitorProduct: [] as any[],
      competitorShelf: [] as any[],
      competitorScanner: [] as any[],
    };
    const competitorUrls = new Set<string>();
    for (const product of productRows) {
      if (!product || typeof product !== "object") continue;
      if (String(product.item_scope || "OUR").toUpperCase() === "COMPETITOR") {
        const compLabel = product.descriptions || product.barcode || "คู่แข่ง";
        [
          [product.img_product, "competitorProduct", "สินค้า"],
          [product.img_shelf, "competitorShelf", "เชลฟ์"],
          [product.img_stock_scanner, "competitorScanner", "สแกนสต๊อก"],
        ].forEach(([url, bucket, text]) => {
          if (url && typeof url === "string" && url.trim()) {
            competitorUrls.add(url);
            (competitorEntries as any)[bucket].push({
              url,
              type: bucket,
              label: `คู่แข่ง ${text}: ${compLabel}`,
            });
          }
        });
        continue;
      }
      const productLabel = product.descriptions || product.barcode || "สินค้า";
      [
        [product.img_product, "img_product", `รูปสินค้า: ${productLabel}`],
        [product.img_shelf, "img_shelf", `รูปเชลฟ์ชั้นวาง: ${productLabel}`],
        [
          product.img_stock_scanner,
          "img_stock_scanner",
          `รูปสแกนสต๊อก: ${productLabel}`,
        ],
      ].forEach(([url, type, label]) => {
        if (url && typeof url === "string" && url.trim()) {
          productPhotoEntries.push({ url, type, label });
        }
      });
    }

    const allPhotos = [...normalizedPhotos, ...productPhotoEntries].filter(
      (p) => !p?.url || !competitorUrls.has(p.url),
    );

    const staffHolding = allPhotos.filter(
      (p) =>
        p.type === "staff_holding" ||
        (p.label && p.label.includes("พนักงานถือสินค้า")),
    );
    const customerBasket = allPhotos.filter(
      (p) =>
        p.type?.startsWith("customer_basket") ||
        (p.label && (p.label.includes("ตะกร้า") || p.label.includes("ลูกค้า"))),
    );
    const atmosphere = allPhotos.filter(
      (p) =>
        p.type?.startsWith("atmosphere") ||
        (p.label && p.label.includes("บรรยากาศ")),
    );
    const product = allPhotos.filter(
      (p) =>
        p.type === "img_product" || (p.label && p.label.includes("รูปสินค้า")),
    );
    const shelf = allPhotos.filter(
      (p) =>
        p.type === "img_shelf" || (p.label && p.label.includes("รูปเชลฟ์")),
    );
    const stockScanner = allPhotos.filter(
      (p) =>
        p.type === "img_stock_scanner" ||
        (p.label && p.label.includes("สแกนสต๊อก")),
    );

    return {
      staffHolding,
      customerBasket,
      atmosphere,
      product,
      shelf,
      stockScanner,
      ...competitorEntries,
    };
  };

  useEffect(() => {
    fetchProductsData().then(setReportProducts);
  }, []);

  const renderPhotoCell = (photos: any[], defaultLabel: string) => {
    if (!photos || photos.length === 0) {
      return <span className="text-slate-300 font-mono text-[10px]">-</span>;
    }
    return (
      <div className="flex items-center gap-1.5 whitespace-nowrap justify-center max-w-[180px] mx-auto">
        {photos.map((photo: any, pIdx: number) => (
          <div
            key={pIdx}
            onClick={() =>
              handleViewImage(
                photo.url,
                photo.label || `${defaultLabel} ที่ ${pIdx + 1}`,
              )
            }
            className="photo-preview-shell relative group cursor-pointer rounded-xl p-1.5 transition duration-200"
            title={photo.label || "คลิกเพื่อดูรูปใหญ่"}
          >
            <img
              src={photo.url}
              alt={photo.label || defaultLabel}
              className="w-12 h-12 sm:w-14 sm:h-14 object-cover rounded-lg border border-slate-200 group-hover:border-blue-500 group-hover:scale-105 transition-transform shadow-sm"
            />
            <span className="absolute -top-1 -right-1 bg-blue-600 text-white text-[8px] font-black px-1.5 py-0.5 rounded-full shadow-sm">
              {pIdx + 1}
            </span>
          </div>
        ))}
      </div>
    );
  };

  const totalPacks = filteredData.reduce(
    (s, r) => s + Number(r.actualPacksTotal || 0),
    0,
  );
  const totalCompetitorSales = filteredData.reduce((total, row) => {
    const productRows =
      row.products || row.pg_daily_report_products || row.items;
    if (!Array.isArray(productRows)) return total;
    return (
      total +
      productRows.reduce((rowTotal: number, product: any) => {
        if (String(product.item_scope || "").toUpperCase() !== "COMPETITOR") {
          return rowTotal;
        }
        const quantity = Number(product.sales_qty ?? product.salesQty ?? 0);
        return rowTotal + (Number.isFinite(quantity) ? quantity : 0);
      }, 0)
    );
  }, 0);
  const totalTraffic = filteredData.reduce(
    (s, r) => s + Number(r.traffic || 0),
    0,
  );
  const totalApproach = filteredData.reduce(
    (s, r) => s + Number(r.approach || 0),
    0,
  );
  const totalClosed = filteredData.reduce(
    (s, r) => s + Number(r.closedSales || 0),
    0,
  );
  const avgClosingRate =
    totalApproach > 0 ? Math.round((totalClosed / totalApproach) * 100) : 0;

  // 💰 ยอดขายรวมคำนวณจากสินค้าใน catalog
  const totalRevenue = useMemo(() => {
    return filteredData.reduce((sum, row) => {
      const accountName = getAccountName(
        row.storeName,
        row.storeCode,
        row.account,
      );
      const isBigC = accountName === "Big C";
      let rowRev = 0;
      activeReportProducts.forEach((prod) => {
        const info = getProductInfo(row, prod.barcode, isBigC);
        if (
          typeof info.salesQty === "number" &&
          typeof info.priceOur === "number" &&
          !isNaN(info.salesQty) &&
          !isNaN(info.priceOur)
        ) {
          rowRev += info.salesQty * info.priceOur;
        }
      });
      return sum + rowRev;
    }, 0);
  }, [filteredData, activeReportProducts]);

  const filteredSalarySummary = useMemo(() => {
    let result = [...salarySummaryData];

    if (selectedUser !== "ALL") {
      result = result.filter(
        (item) =>
          String(item.userId || item.userEmpId).trim() ===
          String(selectedUser).trim(),
      );
    }

    if (selectedStore !== "ALL") {
      result = result.filter(
        (item) =>
          String(item.storeCode).trim() === String(selectedStore).trim(),
      );
    }

    if (selectedAccount !== "ALL") {
      result = result.filter(
        (item) =>
          getAccountName(item.storeName, item.storeCode, item.account) ===
          selectedAccount,
      );
    }

    return result;
  }, [salarySummaryData, selectedAccount, selectedUser, selectedStore]);

  const totalBaseWage = useMemo(() => {
    if (isAdmin || filteredSalarySummary.length > 0) {
      return filteredSalarySummary.reduce(
        (sum, item) => sum + Number(item.totalDailyWage || item.baseWage || 0),
        0,
      );
    }

    const uniqueUserDays = new Set<string>();
    let fallbackWage = 0;
    filteredData.forEach((r) => {
      const userDateKey = `${r.userId}_${r.reportDate}`;
      if (!uniqueUserDays.has(userDateKey)) {
        uniqueUserDays.add(userDateKey);
        fallbackWage += Number(r.dailyWage || 700);
      }
    });
    return fallbackWage;
  }, [isAdmin, filteredSalarySummary, filteredData]);

  const totalCommission = useMemo(() => {
    if (isAdmin || filteredSalarySummary.length > 0) {
      return filteredSalarySummary.reduce(
        (sum, item) =>
          sum + Number(item.totalCommission || item.commission || 0),
        0,
      );
    }

    let totalComm = 0;
    filteredData.forEach((row) => {
      const rowTotalSales = getRowTotalSalesPcs(row);
      totalComm += calculateDailyCommission(rowTotalSales);
    });

    return totalComm;
  }, [isAdmin, filteredSalarySummary, filteredData]);

  const totalStaffExpense = totalBaseWage + totalCommission;
  const netProfit = totalRevenue - totalStaffExpense;
  const profitMarginPercent =
    totalRevenue > 0 ? (netProfit / totalRevenue) * 100 : 0;

  const summaryStats = [
    {
      label: "รายงานแสดง",
      value: `${filteredData.length.toLocaleString()} รายการ`,
      tone: "bg-blue-50 text-blue-700",
      icon: BarChart3,
    },
    {
      label: "ประสิทธิภาพปิดการขาย",
      value: `${avgClosingRate}%`,
      tone: "bg-emerald-50 text-emerald-700",
      icon: CheckCircle2,
    },
    {
      label: "คาดการณ์กำไรสุทธิ",
      value: `฿${netProfit.toLocaleString()}`,
      tone:
        netProfit >= 0
          ? "bg-emerald-50 text-emerald-700"
          : "bg-rose-50 text-rose-700",
      icon: TrendingUp,
    },
    {
      label: "อัปเดตล่าสุด",
      value: currentTime || "กำลังโหลด...",
      tone: "bg-slate-100 text-slate-700",
      icon: Calendar,
    },
  ];

  const removePhoto = (type: keyof typeof photoFiles, index: number) => {
    setPhotoFiles((prev) => ({
      ...prev,
      [type]: prev[type].filter((_, i) => i !== index),
    }));
  };

  const handleFileUpload = async (
    type: keyof typeof photoFiles,
    files: FileList | null,
  ) => {
    if (!files || files.length === 0) return;

    try {
      const fileArray = Array.from(files);
      const compressedImages = await Promise.all(
        fileArray.map((file) => compressImage(file)),
      );

      setPhotoFiles((prev) => ({
        ...prev,
        [type]: [...prev[type], ...compressedImages],
      }));
    } catch (err) {
      Swal.fire("ข้อผิดพลาด", "ไม่สามารถอ่านหรือย่อไฟล์รูปภาพได้", "error");
    }
  };

  const handleCompetitorProductPhotoUpload = async (
    barcode: string,
    field: "img_product" | "img_shelf" | "img_stock_scanner",
    file: File | null,
  ) => {
    if (!file) return;

    try {
      const image = await compressImage(file);
      setEditForm((current: any) => ({
        ...current,
        products: (current.products || []).map((product: any) =>
          String(product.barcode || "").trim() === barcode
            ? { ...product, [field]: image }
            : product,
        ),
      }));
    } catch {
      Swal.fire("ข้อผิดพลาด", "ไม่สามารถอ่านหรือย่อไฟล์รูปภาพได้", "error");
    }
  };

  const handleEditRow = (row: any) => {
    if (!isAdmin) return;

    const photos = categorizePhotos(row.activityPhotos);
    setPhotoFiles({
      staffHolding: photos.staffHolding.map((p: any) => p.url),
      customerBasket: photos.customerBasket.map((p: any) => p.url),
      atmosphere: photos.atmosphere.map((p: any) => p.url),
      product: photos.product.map((p: any) => p.url),
      shelf: photos.shelf.map((p: any) => p.url),
      stockScanner: photos.stockScanner.map((p: any) => p.url),
    });

    setEditForm({
      id: row.id,
      reportDate: row.reportDate || new Date().toISOString().split("T")[0],
      userId: row.userId || "",
      storeCode: row.storeCode || "",
      promotionId: row.promotionId || row.promotion_id || "",
      promotionGiftGiven:
        row.promotion_gift_given && typeof row.promotion_gift_given === "object"
          ? { ...row.promotion_gift_given }
          : {},
      promotionGiftReceivedQuantities: {},
      promotionGiftReceivedDate:
        row.reportDate || new Date().toISOString().split("T")[0],
      traffic: row.traffic || 0,
      approach: row.approach || 0,
      closedSales: row.closedSales || 0,
      priceGreen: row.priceGreen || 150,
      stockBeforeGreen: row.stockBeforeGreen || 0,
      salesGreen: row.salesGreen || 0,
      stockAfterGreen: row.stockAfterGreen || 0,
      priceBlue: row.priceBlue || 142,
      stockBeforeBlue: row.stockBeforeBlue || 0,
      salesBlue: row.salesBlue || 0,
      stockAfterBlue: row.stockAfterBlue || 0,
      priceOrange: row.priceOrange || 100,
      stockBeforeOrange: row.stockBeforeOrange || 0,
      salesOrange: row.salesOrange || 0,
      stockAfterOrange: row.stockAfterOrange || 0,
      compCellox: row.compCellox || 0,
      compKleenex: row.compKleenex || 0,
      compPaseo: row.compPaseo || 0,
      competitorPrices: row.competitorPrices || {},
      products:
        row.pg_daily_report_products ||
        row.products ||
        row.report_products ||
        [],
      feedback: row.feedback || "",
      competitorPromo: row.competitorPromo || "",
      remark:
        row.remark ||
        row.remark_store ||
        row.remarkStore ||
        row.remarks ||
        row.note ||
        row.notes ||
        "",
    });
    setIsEditModalOpen(true);
  };

  const handleCreateBackdate = () => {
    if (!isAdmin) return;

    setPhotoFiles({
      staffHolding: [],
      customerBasket: [],
      atmosphere: [],
      product: [],
      shelf: [],
      stockScanner: [],
    });

    setEditForm({
      id: null,
      reportDate: new Date().toISOString().split("T")[0],
      userId: allUserOptions[0]?.[0] || "",
      storeCode: "",
      promotionId: promotions[0]?.id || "",
      promotionGiftGiven: {},
      promotionGiftReceivedQuantities: {},
      promotionGiftReceivedDate: new Date().toISOString().split("T")[0],
      traffic: 0,
      approach: 0,
      closedSales: 0,
      priceGreen: 150,
      stockBeforeGreen: 0,
      salesGreen: 0,
      stockAfterGreen: 0,
      priceBlue: 142,
      stockBeforeBlue: 0,
      salesBlue: 0,
      stockAfterBlue: 0,
      priceOrange: 100,
      stockBeforeOrange: 0,
      salesOrange: 0,
      stockAfterOrange: 0,
      compCellox: 0,
      compKleenex: 0,
      compPaseo: 0,
      competitorPrices: {},
      feedback: "",
      competitorPromo: "",
      remark: "",
    });
    setIsEditModalOpen(true);
  };

  const handleSaveByAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;

    if (!editForm.userId || !editForm.storeCode) {
      Swal.fire("ข้อมูลไม่ครบถ้วน", "กรุณาเลือกพนักงานและสาขา", "warning");
      return;
    }

    setSavingAdmin(true);
    try {
      const formattedPhotos = [
        ...photoFiles.staffHolding.map((url) => ({
          url,
          base64: url,
          type: "staff_holding",
          label: "พนักงานถือสินค้า",
        })),
        ...photoFiles.customerBasket.map((url) => ({
          url,
          base64: url,
          type: "customer_basket",
          label: "ถ่ายคู่กับลูกค้า/ตะกร้า",
        })),
        ...photoFiles.atmosphere.map((url) => ({
          url,
          base64: url,
          type: "atmosphere",
          label: "บรรยากาศหน้าร้าน",
        })),
        ...photoFiles.product.map((url) => ({
          url,
          base64: url,
          type: "img_product",
          label: "รูปสินค้า",
        })),
        ...photoFiles.shelf.map((url) => ({
          url,
          base64: url,
          type: "img_shelf",
          label: "รูปเชลฟ์ชั้นวาง",
        })),
        ...photoFiles.stockScanner.map((url) => ({
          url,
          base64: url,
          type: "img_stock_scanner",
          label: "รูปสแกนสต๊อก",
        })),
      ];

      const res = await adminSaveReportWithImagesAction({
        reportId: editForm.id ? Number(editForm.id) : undefined,
        reportDateInput: editForm.reportDate,
        userId: Number(editForm.userId),
        storeCode: editForm.storeCode,
        promotionId: editForm.promotionId
          ? Number(editForm.promotionId)
          : undefined,
        promotionGiftGiven: Object.fromEntries(
          Object.entries(editForm.promotionGiftGiven || {}).filter(
            ([, quantity]) => Number(quantity) > 0,
          ),
        ),
        promotionGiftReceipts: Object.entries(
          editForm.promotionGiftReceivedQuantities || {},
        )
          .filter(([, quantity]) => Number(quantity) > 0)
          .map(([giftKey, quantity]) => ({
            giftKey,
            quantity: Number(quantity),
            receivedDate: editForm.promotionGiftReceivedDate,
          })),
        trafficCount: Number(editForm.traffic || 0),
        approachCount: Number(editForm.approach || 0),
        closedSalesCount: Number(editForm.closedSales || 0),
        priceCompCellox: Number(editForm.compCellox || 0),
        priceCompKleenex: Number(editForm.compKleenex || 0),
        priceCompPaseo: Number(editForm.compPaseo || 0),
        competitorPrices: editForm.competitorPrices || {},
        feedbackStore: editForm.feedback,
        competitorPromotion: editForm.competitorPromo,
        remark: editForm.remark,
        activityPhotos: formattedPhotos,

        priceOurGreen90: Number(editForm.priceGreen || 0),
        stockBeforeGreen90: Number(editForm.stockBeforeGreen || 0),
        salesQtyGreen90: Number(editForm.salesGreen || 0),
        stockAfterGreen90: Number(editForm.stockAfterGreen || 0),

        priceOurBlue90: Number(editForm.priceBlue || 0),
        stockBeforeBlue90: Number(editForm.stockBeforeBlue || 0),
        salesQtyBlue90: Number(editForm.salesBlue || 0),
        stockAfterBlue90: Number(editForm.stockAfterBlue || 0),

        priceOurOrange100: Number(editForm.priceOrange || 0),
        stockBeforeOrange100: Number(editForm.stockBeforeOrange || 0),
        salesQtyOrange100: Number(editForm.salesOrange || 0),
        stockAfterOrange100: Number(editForm.stockAfterOrange || 0),
        products: Array.isArray(editForm.products) ? editForm.products : [],
      });

      if (res.success) {
        Swal.fire(
          "บันทึกสำเร็จ!",
          "ข้อมูลและรูปภาพถูกอัปเดตเรียบร้อยแล้ว",
          "success",
        );
        setIsEditModalOpen(false);
        loadPortalData();
      } else {
        Swal.fire("เกิดข้อผิดพลาด!", res.message, "error");
      }
    } catch (error: any) {
      console.error("Admin report save error:", error);
      Swal.fire(
        "บันทึกไม่สำเร็จ",
        error.message || "กรุณาเข้าสู่ระบบใหม่ด้วยบัญชีผู้ดูแลระบบ",
        "error",
      );
    } finally {
      setSavingAdmin(false);
    }
  };

  const fetchImageAsBuffer = async (
    url: string,
  ): Promise<{ buffer: ArrayBuffer; extension: "jpeg" | "png" } | null> => {
    if (!url || !url.startsWith("http")) return null;

    try {
      const res = await fetch(url, { mode: "cors" });
      if (res.ok) {
        const buffer = await res.arrayBuffer();
        const isPng = url.toLowerCase().includes(".png");
        return { buffer, extension: isPng ? "png" : "jpeg" };
      }
    } catch (e) {
      console.warn(
        "Direct fetch failed for CORS, trying canvas fallback:",
        url,
      );
    }

    return new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = "Anonymous";
      img.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext("2d");
        if (!ctx) return resolve(null);
        ctx.drawImage(img, 0, 0);
        canvas.toBlob(
          async (blob) => {
            if (!blob) return resolve(null);
            const buffer = await blob.arrayBuffer();
            resolve({ buffer, extension: "jpeg" });
          },
          "image/jpeg",
          0.85,
        );
      };
      img.onerror = () => resolve(null);
      img.src = url;
    });
  };

  const getPhotoUrlsArray = (item: any, category: string): string[] => {
    if (!item) return [];
    const urls: string[] = [];

    let activityPhotos: any[] = [];
    const rawActivityPhotos =
      item.activity_photos || item.activityPhotos || item.photos;

    if (rawActivityPhotos) {
      if (typeof rawActivityPhotos === "string") {
        try {
          const parsed = JSON.parse(rawActivityPhotos);
          activityPhotos =
            typeof parsed === "string" ? JSON.parse(parsed) : parsed;
        } catch (e) {
          activityPhotos = [];
        }
      } else if (Array.isArray(rawActivityPhotos)) {
        activityPhotos = rawActivityPhotos;
      }
    }

    const directPhotoMap = [
      ["photo_staff_holding", "staff_holding"],
      ["photo_cheer_sales", "cheer_sales"],
      ["photo_customer_basket_1", "customer_basket"],
      ["photo_customer_basket_2", "customer_basket"],
      ["photo_atmosphere_1", "atmosphere"],
      ["photo_atmosphere_2", "atmosphere"],
    ];

    for (const [fieldName, typeName] of directPhotoMap) {
      const photoUrl = item[fieldName];
      if (photoUrl && typeof photoUrl === "string" && photoUrl.trim()) {
        if (
          (category === "staff_holding" && typeName === "staff_holding") ||
          (category === "customer_basket" && typeName === "customer_basket") ||
          (category === "atmosphere" && typeName === "atmosphere")
        ) {
          urls.push(photoUrl);
        }
      }
    }

    if (Array.isArray(activityPhotos)) {
      activityPhotos.forEach((p: any) => {
        const type = (p.type || p.photoType || "").toLowerCase();
        const url = p.url || p.path || "";
        if (!url) return;

        if (category === "staff_holding" && type.includes("staff_holding"))
          urls.push(url);
        else if (
          category === "customer_basket" &&
          type.includes("customer_basket")
        )
          urls.push(url);
        else if (category === "atmosphere" && type.includes("atmosphere"))
          urls.push(url);
      });
    }

    const productsList =
      item.pg_daily_report_products ||
      item.products ||
      item.report_products ||
      item.items ||
      [];

    if (Array.isArray(productsList) && productsList.length > 0) {
      productsList.forEach((prod: any) => {
        if (category === "img_product" && prod.img_product)
          urls.push(prod.img_product);
        if (category === "img_shelf" && prod.img_shelf)
          urls.push(prod.img_shelf);
        if (
          category === "img_stock_scanner" &&
          (prod.img_stock_scanner || prod.img_scanner)
        ) {
          urls.push(prod.img_stock_scanner || prod.img_scanner);
        }
      });
    } else {
      if (category === "img_product" && item.img_product)
        urls.push(item.img_product);
      if (category === "img_shelf" && item.img_shelf) urls.push(item.img_shelf);
      if (
        category === "img_stock_scanner" &&
        (item.img_stock_scanner || item.img_scanner)
      ) {
        urls.push(item.img_stock_scanner || item.img_scanner);
      }
    }

    return Array.from(new Set(urls.filter(Boolean)));
  };

  const handleExportExcel = async () => {
    const dataToExport = filteredData;

    if (dataToExport.length === 0) {
      Swal.fire("เตือน", "ไม่มีข้อมูลสำหรับ Export", "warning");
      return;
    }

    try {
      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet("PG Full Report");

      const excelColumns: any[] = [
        { header: "NO.", key: "no", width: 6 },
        { header: "สาขา", key: "storeName", width: 25 },
        { header: "พนักงาน", key: "userName", width: 22 },
        { header: "วันที่", key: "reportDate", width: 14 },
        { header: "TARGET (แพ็ค)", key: "target", width: 14 },
        { header: "รายได้เป้าหมาย (บาท)", key: "targetRevenue", width: 18 },
        { header: "โปรโมชัน", key: "targetPromotion", width: 25 },
        { header: "TRAFFIC", key: "traffic", width: 10 },
        { header: "APPROACH", key: "approach", width: 10 },
        { header: "CLOSED", key: "closedSales", width: 10 },
      ];

      activeReportProducts.forEach((prod) => {
        excelColumns.push({
          header: `สต๊อกก่อน (${prod.shortLabel})`,
          key: `sb_${prod.barcode}`,
          width: 14,
        });
      });

      activeReportProducts.forEach((prod) => {
        excelColumns.push({
          header: `ขาย (${prod.shortLabel})`,
          key: `sq_${prod.barcode}`,
          width: 12,
        });
      });

      activeReportProducts.forEach((prod) => {
        excelColumns.push({
          header: `สต๊อกหลัง (${prod.shortLabel})`,
          key: `sa_${prod.barcode}`,
          width: 14,
        });
      });

      activeReportProducts.forEach((prod) => {
        excelColumns.push({
          header: `ราคา (${prod.shortLabel})`,
          key: `pr_${prod.barcode}`,
          width: 12,
        });
      });

      displayedCompetitorItems.forEach((comp) => {
        excelColumns.push({
          header: `ราคาคู่แข่ง: ${comp.label}${comp.source === "campaign" ? ` (${comp.barcode})` : ""}`,
          key: `comp_price_${comp.key}`,
          width: 15,
        });
        excelColumns.push({
          header: `ยอดขายคู่แข่ง: ${comp.label}`,
          key: `comp_sales_${comp.key}`,
          width: 15,
        });
      });

      excelColumns.push(
        { header: "FEEDBACK หน้าร้าน", key: "feedback", width: 30 },
        { header: "โปรคู่แข่ง", key: "competitorPromo", width: 30 },
        { header: "หมายเหตุ", key: "remark", width: 25 },
      );

      PHOTO_COLUMNS_CONFIG.forEach((cat) => {
        for (let i = 0; i < cat.max; i++) {
          excelColumns.push({
            header: `${cat.label}${cat.max > 1 ? ` #${i + 1}` : ""}`,
            key: `photo_${cat.key}_${i}`,
            width: 14,
          });
        }
      });

      worksheet.columns = excelColumns;

      const baseColCount =
        10 +
        activeReportProducts.length * 4 +
        displayedCompetitorItems.length * 2 +
        3;
      const photoCategoryMap: { key: string; colIndex: number }[] = [];
      let photoColCursor = baseColCount;
      PHOTO_COLUMNS_CONFIG.forEach((cat) => {
        for (let i = 0; i < cat.max; i++) {
          photoCategoryMap.push({
            key: `${cat.key}:${i}`,
            colIndex: photoColCursor++,
          });
        }
      });

      for (let i = 0; i < dataToExport.length; i++) {
        const item = dataToExport[i];
        const excelRowIndex = i + 1;

        const accountName = getAccountName(
          item.storeName,
          item.storeCode,
          item.account,
        );
        const isBigC = accountName === "Big C";

        const rowObj: any = {
          no: i + 1,
          storeName: item.storeName || item.store_code || "-",
          userName: item.userName || item.user_id || "-",
          reportDate: item.reportDate || item.report_date || "-",
          target: Number(item.targetPacks ?? item.target ?? 0),
          targetRevenue: Number(item.targetRevenue ?? 0),
          targetPromotion: item.targetPromotionName || "-",
          traffic: Number(item.traffic ?? item.traffic_count ?? 0),
          approach: Number(item.approach ?? item.approach_count ?? 0),
          closedSales: Number(item.closedSales ?? item.closed_sales_count ?? 0),
        };

        activeReportProducts.forEach((prod) => {
          const info = getProductInfo(item, prod.barcode, isBigC);
          rowObj[`sb_${prod.barcode}`] = info.stockBefore;
          rowObj[`sq_${prod.barcode}`] = info.salesQty;
          rowObj[`sa_${prod.barcode}`] = info.stockAfter;
          rowObj[`pr_${prod.barcode}`] = info.priceOur;
        });

        displayedCompetitorItems.forEach((comp) => {
          rowObj[`comp_price_${comp.key}`] =
            comp.source === "campaign"
              ? getCampaignCompetitorPrice(item, comp.barcode || "")
              : getCompetitorVal(item, comp.key);
          rowObj[`comp_sales_${comp.key}`] =
            comp.source === "campaign"
              ? getCampaignCompetitorSalesQty(item, comp.barcode || "")
              : "-";
        });

        rowObj.feedback = item.feedback || item.feedback_store || "-";
        rowObj.competitorPromo =
          item.competitorPromo || item.competitor_promotion || "-";
        rowObj.remark = item.remark || item.remark_store || "-";

        const row = worksheet.addRow(rowObj);
        row.height = 65;
        row.alignment = {
          vertical: "middle",
          horizontal: "center",
          wrapText: true,
        };

        const IMG_WIDTH = 55;
        const IMG_HEIGHT = 55;
        const EMU_PER_PX = 9525;

        const categorized: any = categorizePhotos(
          item.activityPhotos || [],
          item,
        );
        const photosByCategory = await Promise.all(
          photoCategoryMap.map(async (cat) => {
            const [catKey, idx] = cat.key.split(":");
            const photo = categorized[catKey]?.[Number(idx)];
            const validUrls: string[] = photo?.url ? [photo.url] : [];
            const images = await Promise.all(
              validUrls.map((url) => fetchImageAsBuffer(url)),
            );
            return { cat, validUrls, images };
          }),
        );

        for (const { cat, validUrls, images } of photosByCategory) {
          const totalImgs = validUrls.length;

          for (let imgIdx = 0; imgIdx < totalImgs; imgIdx++) {
            const imageData = images[imgIdx];
            if (imageData) {
              try {
                const imageId = workbook.addImage({
                  buffer: imageData.buffer,
                  extension: imageData.extension,
                });

                const pixelLeft =
                  totalImgs === 1 ? 40 : 10 + imgIdx * (IMG_WIDTH + 30);
                const pixelTop = 10;

                worksheet.addImage(imageId, {
                  tl: {
                    nativeCol: cat.colIndex,
                    nativeColOff: pixelLeft * EMU_PER_PX,
                    nativeRow: excelRowIndex,
                    nativeRowOff: pixelTop * EMU_PER_PX,
                  } as any,
                  ext: { width: IMG_WIDTH, height: IMG_HEIGHT },
                  editAs: "oneCell",
                });
              } catch (err) {
                console.error("Embed Image Error:", err);
              }
            }
          }
        }
      }

      const headerRow = worksheet.getRow(1);
      headerRow.height = 28;
      headerRow.font = { bold: true, color: { argb: "FFFFFF" } };
      headerRow.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "1E40AF" },
      };
      headerRow.alignment = { vertical: "middle", horizontal: "center" };

      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      saveAs(
        blob,
        `PG_Report_Full_${new Date().toISOString().slice(0, 10)}.xlsx`,
      );
    } catch (error) {
      console.error("Customer portal Excel export failed:", error);
      Swal.fire(
        "Export ไม่สำเร็จ",
        error instanceof Error ? error.message : "กรุณาลองใหม่อีกครั้ง",
        "error",
      );
    }
  };

  return (
    <div className="portal-shell min-h-screen text-slate-800 font-sans antialiased flex flex-col justify-between">
      <style jsx global>{`
        .portal-shell {
          background:
            radial-gradient(
              circle at top left,
              rgba(96, 165, 250, 0.18),
              transparent 30%
            ),
            radial-gradient(
              circle at top right,
              rgba(14, 165, 233, 0.12),
              transparent 25%
            ),
            linear-gradient(180deg, #f8fbff 0%, #edf4ff 100%);
        }

        .portal-topbar {
          background: linear-gradient(
            135deg,
            #0f172a 0%,
            #1d4ed8 45%,
            #0ea5e9 100%
          );
          box-shadow: 0 10px 30px rgba(15, 23, 42, 0.2);
        }

        .portal-panel {
          background: rgba(255, 255, 255, 0.9);
          border: 1px solid rgba(148, 163, 184, 0.18);
          box-shadow: 0 10px 25px rgba(15, 23, 42, 0.06);
          backdrop-filter: blur(8px);
        }

        .portal-card {
          background: rgba(255, 255, 255, 0.92);
          border: 1px solid rgba(148, 163, 184, 0.18);
          box-shadow: 0 8px 22px rgba(15, 23, 42, 0.06);
          transition:
            transform 0.2s ease,
            box-shadow 0.2s ease;
        }

        .portal-card:hover {
          transform: translateY(-1px);
          box-shadow: 0 14px 28px rgba(15, 23, 42, 0.08);
        }

        .portal-table-row {
          background: rgba(255, 255, 255, 0.92);
        }

        .portal-table-row:nth-child(even) {
          background: rgba(248, 250, 252, 0.9);
        }

        .portal-table-row:hover {
          background: linear-gradient(
            90deg,
            rgba(239, 246, 255, 0.95) 0%,
            rgba(255, 255, 255, 1) 100%
          );
        }

        .photo-preview-shell {
          background: linear-gradient(135deg, #ffffff 0%, #eff6ff 100%);
          border: 1px solid rgba(148, 163, 184, 0.28);
          box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.75);
        }

        .photo-preview-shell:hover {
          border-color: rgba(37, 99, 235, 0.5);
          box-shadow: 0 8px 18px rgba(59, 130, 246, 0.12);
        }

        .portal-button-primary {
          background: linear-gradient(135deg, #0ea5e9 0%, #2563eb 100%);
          box-shadow: 0 8px 18px rgba(37, 99, 235, 0.22);
        }

        .portal-button-primary:hover {
          filter: brightness(1.02);
        }

        .portal-button-soft {
          background: linear-gradient(135deg, #f8fafc 0%, #e2e8f0 100%);
          border: 1px solid rgba(148, 163, 184, 0.3);
        }

        .portal-table-wrap {
          box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.5);
        }

        .dark .portal-table-wrap {
          background: #e0f2fe !important;
          border-color: #93c5fd !important;
          color: #1e3a8a;
        }

        .dark .portal-table-wrap table {
          background: #eff6ff !important;
          color: #1e3a8a;
        }

        .dark .portal-table-wrap thead,
        .dark .portal-table-wrap thead tr,
        .dark .portal-table-wrap thead th {
          background-color: #bfdbfe !important;
          border-color: #93c5fd !important;
          color: #1e3a8a !important;
        }

        .dark .portal-table-wrap tbody {
          background-color: #eff6ff !important;
        }

        .dark .portal-table-wrap .portal-table-row {
          background: #eff6ff !important;
          color: #1e3a8a !important;
        }

        .dark .portal-table-wrap .portal-table-row:nth-child(even) {
          background: #dbeafe !important;
        }

        .dark .portal-table-wrap .portal-table-row:hover {
          background: #bfdbfe !important;
        }

        .dark .portal-table-wrap tbody td {
          background-color: transparent !important;
          border-color: #bfdbfe !important;
          color: #1e3a8a !important;
        }

        @media print {
          @page {
            size: A4 landscape;
            margin: 3mm;
          }
          nav,
          .no-print,
          footer {
            display: none !important;
          }
          body {
            background-color: #ffffff !important;
            font-size: 7px !important;
            color: #000000 !important;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          main {
            max-width: 100% !important;
            padding: 0 !important;
            margin: 0 !important;
          }
          .shadow-xs,
          .shadow-sm,
          .shadow-md {
            box-shadow: none !important;
          }
          .overflow-x-auto,
          .overflow-auto {
            overflow: visible !important;
            max-height: none !important;
          }
          table {
            width: 100% !important;
            font-size: 6.5px !important;
            table-layout: auto !important;
          }
          th,
          td {
            padding: 1.5px 2px !important;
            position: static !important;
          }
          tr {
            page-break-inside: avoid !important;
          }
          img {
            max-width: 18px !important;
            max-height: 18px !important;
          }
        }
      `}</style>

      <div>
        {/* NAV BAR */}
        <nav className="portal-topbar sticky top-0 z-40 no-print">
          <div className="max-w-[98%] sm:max-w-[96%] mx-auto px-2 sm:px-4 min-h-[64px] py-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <img
                src="/rvp.png"
                alt="Riverpro Intertrade Logo"
                className="h-7 sm:h-9 w-auto object-contain flex-shrink-0"
                onError={(e: any) => {
                  e.target.onerror = null;
                  e.target.style.display = "none";
                }}
              />
              <div className="text-left border-l border-slate-200 pl-2 sm:pl-3 min-w-0">
                <span className="text-xs sm:text-sm font-black text-white block leading-tight truncate">
                  Riverpro Intertrade Co., Ltd
                </span>
                <span className="text-[9px] sm:text-[10px] font-bold text-red-600 hidden sm:block tracking-wider uppercase">
                  CUSTOMER MARKETING PORTAL PUSH GIRL PROJECTS
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-3 flex-shrink-0">
              <div className="hidden lg:flex items-center gap-2 px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-700 font-mono text-xs font-bold shadow-xs">
                <Clock size={14} className="text-blue-600 animate-pulse" />
                <span>{currentTime || "กำลังโหลดเวลา..."}</span>
              </div>

              <div className="flex items-center gap-1 sm:gap-2">
                <ThemeToggle className="border border-white/30 bg-white/10 text-white hover:bg-white/20" />
                <Link
                  href="/customer-portal/videos"
                  className="portal-button-soft flex items-center gap-1 px-2.5 py-1.5 text-slate-800 font-bold text-[11px] sm:text-xs rounded-xl transition cursor-pointer whitespace-nowrap"
                >
                  <Video size={14} />
                  <span>คลิปเชียร์ขาย</span>
                </Link>
                <Link
                  href="/koe/chat"
                  className="portal-button-soft flex items-center gap-1 px-2.5 py-1.5 text-slate-800 font-bold text-[11px] sm:text-xs rounded-xl transition cursor-pointer whitespace-nowrap"
                >
                  <MessageCircle size={14} />
                  <span>แชต</span>
                </Link>
                <button
                  onClick={handleExportExcel}
                  className="portal-button-primary flex items-center gap-1.5 px-3 py-1.5 text-white rounded-xl hover:brightness-105 text-sm font-semibold transition-all cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  Export Excel
                </button>
                <button
                  onClick={() => window.print()}
                  className="portal-button-soft flex items-center gap-1 px-2.5 py-1.5 sm:px-3.5 sm:py-2 text-slate-800 font-bold text-[11px] sm:text-xs rounded-xl transition cursor-pointer whitespace-nowrap"
                >
                  <Printer size={13} className="sm:w-3.5 sm:h-3.5" />
                  <span>
                    PDF<span className="hidden sm:inline"> / ปริ้นท์</span>
                  </span>
                </button>
                <button
                  onClick={loadPortalData}
                  className={`portal-button-soft p-1.5 sm:p-2 rounded-xl transition cursor-pointer ${
                    loading ? "animate-spin" : ""
                  }`}
                  title="รีเฟรชข้อมูล"
                >
                  <RefreshCw size={14} className="text-slate-600" />
                </button>
                <button
                  onClick={handlePortalLogout}
                  className="portal-button-soft flex items-center gap-1 px-2.5 py-1.5 text-slate-700 rounded-xl text-[11px] sm:text-xs font-bold transition cursor-pointer whitespace-nowrap"
                  title="ออกจากระบบ"
                >
                  <LogOut size={14} />
                  <span className="hidden sm:inline">ออกจากระบบ</span>
                </button>
              </div>
            </div>
          </div>
        </nav>

        <main className="max-w-[98%] sm:max-w-[96%] mx-auto px-1 sm:px-2 py-4 sm:py-6 space-y-4 sm:space-y-6">
          {/* 🔍 FILTER BAR */}
          <div className="portal-panel p-3 sm:p-4 rounded-3xl flex flex-wrap items-center justify-between gap-3 no-print text-left">
            <div className="flex items-center gap-2 text-slate-700 text-xs font-black">
              <Filter size={16} className="text-blue-600" /> ตัวกรองข้อมูลสถิติ:
            </div>

            <div className="flex flex-wrap items-center gap-2 sm:gap-3 w-full sm:w-auto">
              {isAdmin && (
                <button
                  onClick={handleCreateBackdate}
                  className="flex items-center gap-1 px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs rounded-xl transition shadow-xs cursor-pointer whitespace-nowrap mr-2"
                >
                  <PlusCircle size={14} />
                  <span>คีย์รายงานย้อนหลัง</span>
                </button>
              )}

              {/* 🏷️ ตัวกรองรอบโปรโมชั่น */}
              <div className="flex items-center gap-1 text-xs">
                <Tag size={14} className="text-amber-500" />
                <span className="font-bold text-slate-500">รอบโปรโมชั่น:</span>
                <select
                  value={selectedPromotion}
                  onChange={(e) => {
                    const promotionId = e.target.value;
                    const promotion = promotions.find(
                      (item) => String(item.id) === promotionId,
                    );
                    setSelectedPromotion(promotionId);
                    setSelectedAccount("ALL");
                    setSelectedStore("ALL");
                    setSelectedUser("ALL");
                    setStartDate(
                      String(promotion?.start_date || "").slice(0, 10),
                    );
                    setEndDate(String(promotion?.end_date || "").slice(0, 10));
                  }}
                  className="px-2.5 py-1.5 border border-amber-300 rounded-xl font-bold bg-amber-50 focus:bg-white text-xs cursor-pointer text-slate-800 max-w-[min(60vw,320px)] truncate"
                >
                  <option value="ALL">-- ทุกรอบโปรโมชั่น --</option>
                  {promotions.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.campaign_title ||
                        p.title ||
                        p.name ||
                        `รอบโปรโมชั่น #${p.id}`}{" "}
                      ({p.start_date} ~ {p.end_date})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-1 text-xs">
                <Layers size={14} className="text-slate-400" />
                <span className="font-bold text-slate-500">Account:</span>
                <select
                  value={selectedAccount}
                  onChange={(e) => {
                    setSelectedAccount(e.target.value);
                    setSelectedStore("ALL");
                    setSelectedUser("ALL");
                  }}
                  className="px-2.5 py-1.5 border rounded-xl font-bold bg-slate-50 focus:bg-white text-xs cursor-pointer text-slate-700"
                >
                  <option value="ALL">-- ทุก Account --</option>
                  {accountOptions.map((acc) => (
                    <option key={acc} value={acc}>
                      {acc}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-1 text-xs">
                <span className="font-bold text-slate-500">สาขา:</span>
                <select
                  value={selectedStore}
                  onChange={(e) => {
                    setSelectedStore(e.target.value);
                    setSelectedUser("ALL");
                  }}
                  className="px-2.5 py-1.5 border rounded-xl font-bold bg-slate-50 focus:bg-white text-xs cursor-pointer text-slate-700 max-w-[160px] sm:max-w-[200px] truncate"
                >
                  <option value="ALL">-- ทุกสาขา --</option>
                  {storeOptions.map(([code, name]) => (
                    <option key={code} value={code}>
                      {name} ({code})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-1 text-xs">
                <span className="font-bold text-slate-500">พนักงาน:</span>
                <select
                  value={selectedUser}
                  onChange={(e) => setSelectedUser(e.target.value)}
                  className="px-2.5 py-1.5 border rounded-xl font-bold bg-slate-50 focus:bg-white text-xs cursor-pointer text-slate-700 max-w-[150px] sm:max-w-[180px] truncate"
                >
                  <option value="ALL">-- พนักงานทุกคน --</option>
                  {userOptions.map(([id, name]) => (
                    <option key={id} value={id}>
                      {name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-1 text-xs">
                <Calendar size={14} className="text-slate-400" />
                <span className="font-bold text-slate-500">วันที่:</span>
                <input
                  type="date"
                  value={startDate}
                  min={campaignStartDate || undefined}
                  max={endDate || campaignEndDate || undefined}
                  onChange={(e) => {
                    const value = e.target.value || campaignStartDate;
                    const latestDate = endDate || campaignEndDate;
                    setStartDate(
                      value && campaignStartDate && value < campaignStartDate
                        ? campaignStartDate
                        : value && latestDate && value > latestDate
                          ? latestDate
                          : value,
                    );
                  }}
                  className="px-2 py-1.5 border rounded-xl font-bold bg-slate-50 focus:bg-white text-xs text-slate-700"
                />
                <span className="text-slate-400">ถึง</span>
                <input
                  type="date"
                  value={endDate}
                  min={startDate || campaignStartDate || undefined}
                  max={campaignEndDate || undefined}
                  onChange={(e) => {
                    const value = e.target.value || campaignEndDate;
                    const earliestDate = startDate || campaignStartDate;
                    setEndDate(
                      value && campaignEndDate && value > campaignEndDate
                        ? campaignEndDate
                        : value && earliestDate && value < earliestDate
                          ? earliestDate
                          : value,
                    );
                  }}
                  className="px-2 py-1.5 border rounded-xl font-bold bg-slate-50 focus:bg-white text-xs text-slate-700"
                />
              </div>
            </div>
          </div>

          {campaignGiftInventory.length > 0 && (
            <section className="portal-panel p-3 sm:p-4 rounded-3xl text-left">
              <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-2">
                <h2 className="text-xs font-black text-slate-800">
                  สต๊อกของแถมแคมเปญ
                </h2>
                <span className="text-[10px] font-bold text-slate-500">
                  รับเข้ารวม - แจกสะสม = คงเหลือ
                </span>
              </div>
              <div className="mt-2 overflow-x-auto">
                <table className="w-full min-w-[600px] text-[10px]">
                  <thead className="text-slate-500">
                    <tr className="border-b border-slate-100 text-left">
                      <th className="px-2 py-2 font-bold">แคมเปญ / ของแถม</th>
                      <th className="px-2 py-2 font-bold">ประเภท</th>
                      <th className="px-2 py-2 font-bold">สาขา</th>
                      <th className="px-2 py-2 font-bold">
                        วันที่รับเข้า / จำนวน
                      </th>
                      <th className="px-2 py-2 text-right font-bold">
                        รับเข้า
                      </th>
                      <th className="px-2 py-2 text-right font-bold">
                        แจกแล้ว
                      </th>
                      <th className="px-2 py-2 text-right font-bold">
                        คงเหลือ
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {campaignGiftInventory
                      .filter(
                        (row) =>
                          selectedPromotion === "ALL" ||
                          String(row.key).startsWith(`${selectedPromotion}:`),
                      )
                      .filter(
                        (row) =>
                          selectedStore === "ALL" ||
                          row.storeCode === selectedStore,
                      )
                      .map((row) => (
                        <tr key={row.key} className="border-b border-slate-50">
                          <td className="px-2 py-2">
                            <span className="block font-bold text-slate-800">
                              {row.giftName}
                            </span>
                            <span className="block text-[9px] text-slate-500">
                              {row.campaign}
                            </span>
                          </td>
                          <td className="px-2 py-2 text-slate-600">
                            {row.sourceType === "STORE_PICKUP"
                              ? "หยิบหน้าร้าน"
                              : "ส่งจากบริษัท"}
                          </td>
                          <td className="px-2 py-2 text-slate-600">
                            {row.storeName}
                          </td>
                          <td className="px-2 py-2 text-slate-600">
                            {row.receiptHistory.length
                              ? row.receiptHistory
                                  .sort((left: any, right: any) =>
                                    right.receivedDate.localeCompare(
                                      left.receivedDate,
                                    ),
                                  )
                                  .map((receipt: any, index: number) => (
                                    <span
                                      key={`${receipt.receivedDate}-${index}`}
                                      className="block whitespace-nowrap"
                                    >
                                      {receipt.receivedDate}: {receipt.quantity}{" "}
                                      ชิ้น
                                    </span>
                                  ))
                              : "ยังไม่มีรับเข้า"}
                          </td>
                          <td className="px-2 py-2 text-right font-mono">
                            {row.received}
                          </td>
                          <td className="px-2 py-2 text-right font-mono">
                            {row.given}
                          </td>
                          <td
                            className={`px-2 py-2 text-right font-mono font-black ${row.remaining < 10 ? "animate-pulse text-red-600" : "text-emerald-700"}`}
                          >
                            {row.remaining} ชิ้น
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          <div className="portal-panel p-3 sm:p-4 rounded-3xl no-print">
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
              {summaryStats
                .filter((stat) => isAdmin || stat.label !== "คาดการณ์กำไรสุทธิ")
                .map((stat) => {
                  const Icon = stat.icon;
                  return (
                    <div
                      key={stat.label}
                      className={`rounded-2xl border border-slate-200 ${stat.tone} p-3 flex items-center gap-3`}
                    >
                      <div className="p-2 rounded-xl bg-white/80 shadow-xs">
                        <Icon size={16} />
                      </div>
                      <div className="min-w-0">
                        <p className="text-[9px] font-black uppercase tracking-[0.12em] opacity-70">
                          {stat.label}
                        </p>
                        <p className="mt-1 text-sm font-black leading-tight break-words">
                          {stat.value}
                        </p>
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>

          {/* 💵 FINANCIAL KPI CARDS */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 text-left">
            <div className="portal-card p-4 rounded-2xl flex flex-col justify-between">
              <div className="flex items-center justify-between mb-1">
                <span className="text-[10px] font-bold text-slate-400 block uppercase">
                  ยอดขายรวมทั้งหมด ({activeReportProducts.length} SKU)
                </span>
                <div className="p-2 bg-blue-50 text-blue-600 rounded-xl">
                  <DollarSign size={18} />
                </div>
              </div>
              <div>
                <span className="text-xl font-black text-blue-900 block tracking-tight">
                  ฿{totalRevenue.toLocaleString()}
                </span>
                <p className="text-[10px] font-bold text-slate-500 mt-1">
                  คำนวณสะสมตามยอดขายจริงครบทุกรายการสินค้า
                </p>
              </div>
            </div>

            {isAdmin && (
              <>
                <div className="portal-card p-4 rounded-2xl flex flex-col justify-between">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[10px] font-bold text-slate-400 block uppercase">
                      รายจ่ายพนักงาน PG (ทำจ่ายทุก 3 วัน: ศุกร์-อาทิตย์)
                    </span>
                    <div className="p-2 bg-purple-50 text-purple-600 rounded-xl">
                      <Users size={18} />
                    </div>
                  </div>
                  <div>
                    <span className="text-xl font-black text-purple-900 block tracking-tight">
                      ฿{totalStaffExpense.toLocaleString()}
                    </span>
                    <div className="mt-2 pt-1.5 border-t border-slate-100 flex justify-between text-[10px] font-bold text-slate-600">
                      <span>ค่าแรง: ฿{totalBaseWage.toLocaleString()}</span>
                      <span className="text-purple-700">
                        คอมมิชชั่น: ฿{totalCommission.toLocaleString()}
                      </span>
                    </div>
                  </div>
                </div>

                <div
                  className={`portal-card p-4 rounded-2xl flex flex-col justify-between ${
                    netProfit >= 0
                      ? "border-emerald-200 bg-emerald-50/50"
                      : "border-rose-200 bg-rose-50/50"
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[10px] font-bold text-slate-500 block uppercase">
                      กำไร / ขาดทุน สุทธิ
                    </span>
                    <div
                      className={`p-2 rounded-xl ${
                        netProfit >= 0
                          ? "bg-emerald-100 text-emerald-700"
                          : "bg-rose-100 text-rose-700"
                      }`}
                    >
                      <TrendingUp size={18} />
                    </div>
                  </div>
                  <div>
                    <span
                      className={`text-xl font-black block tracking-tight ${
                        netProfit >= 0 ? "text-emerald-700" : "text-rose-700"
                      }`}
                    >
                      {netProfit >= 0 ? "+" : ""}฿{netProfit.toLocaleString()}
                    </span>
                    <p className="text-[10px] font-bold text-slate-500 mt-1">
                      คำนวณจาก: ยอดขายรวม - (ค่าแรง + คอมมิชชั่น)
                    </p>
                  </div>
                </div>

                <div className="portal-card p-4 rounded-2xl flex flex-col justify-between">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[10px] font-bold text-slate-400 block uppercase">
                      อัตราส่วนกำไร (% Margin)
                    </span>
                    <div className="p-2 bg-amber-50 text-amber-600 rounded-xl">
                      <Percent size={18} />
                    </div>
                  </div>
                  <div>
                    <span
                      className={`text-xl font-black block tracking-tight ${
                        profitMarginPercent >= 0
                          ? "text-emerald-600"
                          : "text-rose-600"
                      }`}
                    >
                      {profitMarginPercent.toFixed(1)}%
                    </span>
                    <p className="text-[10px] font-bold text-slate-500 mt-1">
                      เกณฑ์ คอมมิชชั่น: 30ชิ้น=100฿ | 40ชิ้น=200฿ | เกิน
                      40ชิ้น+100฿/10ชิ้น
                    </p>
                  </div>
                </div>
              </>
            )}
          </div>

          {/* 📈 OPERATIONAL KPI CARDS */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3 sm:gap-4 text-left">
            <div className="portal-card p-4 rounded-2xl flex items-center gap-3">
              <div className="p-3 bg-blue-50 text-blue-600 rounded-xl">
                <ShoppingBag size={20} />
              </div>
              <div>
                <span className="text-[10px] font-bold text-slate-400 block uppercase">
                  ยอดขายสะสมรวม
                </span>
                <span className="text-lg font-black text-slate-800 block">
                  {totalPacks.toLocaleString()} ห่อ
                </span>
              </div>
            </div>

            <div className="portal-card p-4 rounded-2xl flex items-center gap-3 border-rose-200/70">
              <div className="p-3 bg-rose-50 text-rose-600 rounded-xl">
                <Tag size={20} />
              </div>
              <div>
                <span className="text-[10px] font-bold text-slate-400 block uppercase">
                  ยอดขายสินค้าคู่แข่ง
                </span>
                <span className="text-lg font-black text-rose-700 block">
                  {totalCompetitorSales.toLocaleString()} ชิ้น
                </span>
              </div>
            </div>

            <div className="portal-card p-4 rounded-2xl flex items-center gap-3">
              <div className="p-3 bg-slate-100 text-slate-600 rounded-xl">
                <Users size={20} />
              </div>
              <div>
                <span className="text-[10px] font-bold text-slate-400 block uppercase">
                  จำนวนลูกค้าเดินผ่าน (Traffic)
                </span>
                <span className="text-lg font-black text-slate-800 block">
                  {totalTraffic.toLocaleString()} คน
                </span>
              </div>
            </div>

            <div className="portal-card p-4 rounded-2xl flex items-center gap-3">
              <div className="p-3 bg-amber-50 text-amber-600 rounded-xl">
                <MessageCircle size={20} />
              </div>
              <div>
                <span className="text-[10px] font-bold text-slate-400 block uppercase">
                  เข้าไปทักทาย (Approach)
                </span>
                <span className="text-lg font-black text-slate-800 block">
                  {totalApproach.toLocaleString()} คน
                </span>
              </div>
            </div>

            <div className="portal-card p-4 rounded-2xl flex items-center gap-3">
              <div className="p-3 bg-emerald-50 text-emerald-600 rounded-xl">
                <CheckCircle2 size={20} />
              </div>
              <div>
                <span className="text-[10px] font-bold text-slate-400 block uppercase">
                  อัตราปิดการขาย (Closing Rate)
                </span>
                <span className="text-lg font-black text-emerald-600 block">
                  {avgClosingRate}% ({totalClosed} บิล)
                </span>
              </div>
            </div>
          </div>

          {/* 📣 STOCK AND SALES ALERTS */}
          <section className="text-left" aria-label="แจ้งเตือนและอันดับยอดขาย">
            <h2 className="mb-2 text-xs font-black text-slate-700">
              แจ้งเตือนและอันดับยอดขาย
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-3">
              <div
                className="portal-card group relative z-0 p-4 rounded-2xl border-rose-200 bg-rose-50/50 hover:z-50 focus-within:z-50"
                tabIndex={0}
                aria-label="สินค้าเหลือน้อยกว่า 3 ชิ้น เลื่อนเมาส์หรือโฟกัสเพื่อดูรายการและสต๊อกจริง"
                title={salesAlertSummary.lowStockItems
                  .map(
                    (item) =>
                      `${item.product.shortLabel}: ${item.stockAfter} ชิ้น | ${item.storeName} | ${item.reportDate}`,
                  )
                  .join("\n")}
              >
                <p className="text-[10px] font-bold text-rose-700">
                  สินค้าเหลือน้อยกว่า 3 ชิ้น
                </p>
                <p className="mt-1 text-xl font-black text-rose-700">
                  {salesAlertSummary.lowStockCount.toLocaleString()} รายการ
                </p>
                <p className="text-[10px] font-bold text-slate-500">
                  นับรายการสินค้า-สาขาที่สต๊อกหลังขายต่ำกว่า 3
                </p>
                <div
                  id="low-stock-tooltip"
                  role="tooltip"
                  className="invisible absolute left-0 top-full z-[60] mt-2 max-h-64 w-80 max-w-[calc(100vw-2rem)] overflow-y-auto rounded-xl border border-rose-200 bg-white p-3 text-left opacity-0 shadow-xl transition-opacity group-hover:visible group-hover:opacity-100 group-focus-within:visible group-focus-within:opacity-100"
                >
                  <p className="mb-2 border-b border-slate-100 pb-2 text-xs font-black text-slate-800">
                    รายการสินค้าและสต๊อกคงเหลือจริง
                  </p>
                  {salesAlertSummary.lowStockItems.length > 0 ? (
                    <div className="space-y-2">
                      {salesAlertSummary.lowStockItems.map((item, index) => (
                        <div
                          key={`${item.product.barcode}-${item.storeName}-${item.reportDate}-${index}`}
                          className="flex items-start justify-between gap-3 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="font-bold text-slate-800">
                              {item.product.shortLabel}
                            </p>
                            <p className="break-words text-[10px] text-slate-500">
                              {item.storeName} | {item.reportDate}
                            </p>
                          </div>
                          <span className="shrink-0 font-black text-rose-700">
                            {item.stockAfter.toLocaleString()} ชิ้น
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500">
                      ไม่พบสินค้าเหลือน้อยกว่า 3 ชิ้น
                    </p>
                  )}
                </div>
              </div>

              <div className="portal-card p-4 rounded-2xl">
                <p className="text-[10px] font-bold text-slate-500">
                  สินค้าขายสูงสุด
                </p>
                <p className="mt-1 text-sm font-black text-emerald-700 break-words">
                  {salesAlertSummary.highestProduct?.product.shortLabel ||
                    "ไม่มีข้อมูล"}
                </p>
                <p className="text-[10px] font-bold text-slate-500">
                  {salesAlertSummary.highestProduct
                    ? `${salesAlertSummary.highestProduct.total.toLocaleString()} ชิ้น`
                    : "-"}
                </p>
              </div>

              <div className="portal-card p-4 rounded-2xl">
                <p className="text-[10px] font-bold text-slate-500">
                  สินค้าขายต่ำสุด
                </p>
                <p className="mt-1 text-sm font-black text-amber-700 break-words">
                  {salesAlertSummary.lowestProduct?.product.shortLabel ||
                    "ไม่มีข้อมูล"}
                </p>
                <p className="text-[10px] font-bold text-slate-500">
                  {salesAlertSummary.lowestProduct
                    ? `${salesAlertSummary.lowestProduct.total.toLocaleString()} ชิ้น`
                    : "-"}
                </p>
              </div>

              <div className="portal-card p-4 rounded-2xl">
                <p className="text-[10px] font-bold text-slate-500">
                  สาขาขายสูงสุด
                </p>
                <p className="mt-1 text-sm font-black text-blue-700 break-words">
                  {salesAlertSummary.highestStore?.name || "ไม่มีข้อมูล"}
                </p>
                <p className="text-[10px] font-bold text-slate-500">
                  {salesAlertSummary.highestStore
                    ? `${salesAlertSummary.highestStore.total.toLocaleString()} ชิ้น`
                    : "-"}
                </p>
              </div>

              <div className="portal-card p-4 rounded-2xl">
                <p className="text-[10px] font-bold text-slate-500">
                  สาขาขายต่ำสุด
                </p>
                <p className="mt-1 text-sm font-black text-orange-700 break-words">
                  {salesAlertSummary.lowestStore?.name || "ไม่มีข้อมูล"}
                </p>
                <p className="text-[10px] font-bold text-slate-500">
                  {salesAlertSummary.lowestStore
                    ? `${salesAlertSummary.lowestStore.total.toLocaleString()} ชิ้น`
                    : "-"}
                </p>
              </div>
            </div>
          </section>

          {/* 📊 CHARTS */}
          <ReportChartBuilder
            title="กราฟวิเคราะห์ข้อมูลตามตัวเลือก"
            rows={comparisonChartRows}
            dimensions={CUSTOMER_CHART_DIMENSIONS}
            metrics={CUSTOMER_CHART_METRICS}
            defaultDimension="category"
            defaultMetric="salesQty"
            defaultSeries="itemType"
            topRankLimit={5}
            pairedComparison
          />

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
            {/* CHART 1: ยอดขายแยกตามสินค้าใน catalog */}
            <div className="portal-card p-4 sm:p-5 rounded-2xl text-left">
              <div className="flex justify-between items-center border-b pb-2 mb-3">
                <h3 className="text-xs font-black text-slate-800 flex items-center gap-1.5">
                  <BarChart3 size={16} className="text-blue-600" />
                  1. ยอดขายรวมแยกรายสินค้า
                </h3>
                <span className="text-[9px] bg-blue-50 text-blue-700 font-bold px-2 py-0.5 rounded-md">
                  ค่าเฉลี่ย · Top 5
                </span>
              </div>
              <div className="h-52 w-full sm:h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={chart1TopProducts}
                    layout="vertical"
                    margin={{ top: 8, right: 18, left: 4, bottom: 4 }}
                  >
                    <CartesianGrid horizontal={false} stroke="#f1f5f9" />
                    <XAxis type="number" tick={{ fontSize: 9 }} />
                    <YAxis
                      type="category"
                      dataKey="shortLabel"
                      width={124}
                      tick={{ fontSize: 9 }}
                    />
                    <Tooltip
                      formatter={(value) => [
                        `${Number(value).toLocaleString()} ชิ้น/รายงาน`,
                        "ค่าเฉลี่ย",
                      ]}
                    />
                    <Bar
                      dataKey="average"
                      name="ค่าเฉลี่ย"
                      shape={PrismBarShape}
                    >
                      {chart1TopProducts.map((product) => (
                        <Cell key={product.barcode} fill={product.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* CHART 2: Funnel */}
            <div className="portal-card p-4 sm:p-5 rounded-2xl text-left">
              <div className="flex justify-between items-center border-b pb-2 mb-3">
                <h3 className="text-xs font-black text-slate-800 flex items-center gap-1.5">
                  <TrendingUp size={16} className="text-emerald-600" />
                  2. สถิติ Funnel (Traffic/Approach/Closed)
                </h3>
                <span className="text-[9px] bg-emerald-50 text-emerald-700 font-bold px-2 py-0.5 rounded-md">
                  {selectedStore === "ALL" ? "แยก Account" : "แยกรายวัน"}
                </span>
              </div>
              <div className="h-60 w-full sm:h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Tooltip content={<CustomFunnelTooltip />} />
                    <Legend
                      wrapperStyle={{ fontSize: "10px", fontWeight: "bold" }}
                    />
                    <Pie
                      data={chart2Data}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="52%"
                      innerRadius={43}
                      outerRadius={76}
                      paddingAngle={2}
                      legendType="none"
                      isAnimationActive={false}
                    >
                      {chart2Data.map((entry) => (
                        <Cell
                          key={`depth-${entry.name}`}
                          fill={entry.depthFill}
                          stroke={entry.depthFill}
                        />
                      ))}
                    </Pie>
                    <Pie
                      data={chart2Data}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="44%"
                      innerRadius={43}
                      outerRadius={76}
                      paddingAngle={2}
                    >
                      {chart2Data.map((entry) => (
                        <Cell
                          key={entry.name}
                          fill={entry.fill}
                          stroke="#ffffff"
                          strokeWidth={1.5}
                        />
                      ))}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* CHART 3: ราคาเปรียบเทียบทุก SKU เรา vs ทุกรายการคู่แข่ง */}
            <div className="portal-card p-4 sm:p-5 rounded-2xl text-left">
              <div className="flex justify-between items-center border-b pb-2 mb-3">
                <h3 className="text-xs font-black text-slate-800 flex items-center gap-1.5">
                  <TrendingUp size={16} className="text-sky-600" />
                  3. เปรียบเทียบราคาหน้าร้านทุก SKU vs คู่แข่ง (บาท)
                </h3>
                <span className="text-[9px] bg-sky-50 text-sky-700 font-bold px-2 py-0.5 rounded-md">
                  {chart3Data.length} วัน · {topPriceChartSeries.length} เส้น
                </span>
              </div>
              <div className="relative h-64 w-full sm:h-72">
                {chart3Data.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-xs text-slate-400 font-bold">
                    ไม่มีข้อมูลราคาในวันที่ระบุ
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart
                      data={chart3Data}
                      margin={{ top: 10, right: 12, left: -12, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                      <XAxis
                        dataKey="date"
                        tick={{ fontSize: 10, fontWeight: "bold" }}
                      />
                      <YAxis
                        tick={{ fontSize: 9, fontWeight: "bold" }}
                        tickFormatter={(value) => `${value} ฿`}
                      />
                      <Tooltip
                        formatter={(value, name) => [`${value} ฿`, name]}
                        labelFormatter={(label) => `วันที่ ${label}`}
                      />
                      <Legend
                        wrapperStyle={{
                          fontSize: "9px",
                          fontWeight: "bold",
                          lineHeight: "18px",
                        }}
                      />
                      {topPriceChartSeries.map((series, index) => (
                        <Line
                          key={series.dataKey}
                          type="monotone"
                          dataKey={series.dataKey}
                          name={series.name}
                          stroke={series.color}
                          strokeWidth={Math.max(1.5, 2.8 - index * 0.25)}
                          strokeOpacity={Math.max(0.45, 1 - index * 0.12)}
                          dot={false}
                          activeDot={{ r: 4 }}
                        />
                      ))}
                    </LineChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            {/* CHART 4: แนวโน้มยอดขาย SKU ตามวัน */}
            <div className="portal-card p-4 sm:p-5 rounded-2xl text-left">
              <div className="flex justify-between items-center border-b pb-2 mb-3">
                <h3 className="text-xs font-black text-slate-800 flex items-center gap-1.5">
                  <TrendingUp size={16} className="text-amber-600" />
                  4. แนวโน้มยอดขาย SKU ตามวัน
                </h3>
                <span className="text-[9px] bg-amber-50 text-amber-700 font-bold px-2 py-0.5 rounded-md">
                  {chart4Data.length} วัน · {topTrendProducts.length} SKU
                </span>
              </div>
              <div className="h-60 w-full sm:h-64">
                {chart4Data.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-xs text-slate-400 font-bold">
                    ไม่มีข้อมูลแนวโน้มสินค้า
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart
                      data={chart4Data}
                      margin={{ top: 10, right: 12, left: -12, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                      <XAxis
                        dataKey="date"
                        tick={{ fontSize: 10, fontWeight: "bold" }}
                      />
                      <YAxis tick={{ fontSize: 9, fontWeight: "bold" }} />
                      <Tooltip />
                      <Legend
                        wrapperStyle={{
                          fontSize: "9px",
                          fontWeight: "bold",
                          maxHeight: 38,
                          overflowY: "auto",
                        }}
                      />
                      {topTrendProducts.map((prod, index) => (
                        <Line
                          key={prod.barcode}
                          type="monotone"
                          dataKey={`sales_${prod.barcode}`}
                          name={prod.shortLabel}
                          stroke={prod.color}
                          strokeWidth={Math.max(1.5, 2.8 - index * 0.25)}
                          strokeOpacity={Math.max(0.45, 1 - index * 0.12)}
                          dot={false}
                          activeDot={{ r: 4 }}
                        />
                      ))}
                    </LineChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>
          </div>

          {/* 📋 FULL CUSTOMER REPORT TABLE */}
          {filteredData.length === 0 && !loading ? (
            <div className="portal-panel rounded-3xl p-8 text-center">
              <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-slate-100 text-slate-500 mb-3">
                <Filter size={26} />
              </div>
              <h3 className="text-base font-black text-slate-800">
                ไม่พบข้อมูลรายงานตามเงื่อนไขที่เลือก
              </h3>
              <p className="text-sm text-slate-500 mt-2">
                กรุณาเปลี่ยนเงื่อนไขตัวกรอง
                หรือกดรีเฟรชข้อมูลใหม่เพื่อโหลดรายงานอีกครั้ง
              </p>
            </div>
          ) : (
            <div className="portal-panel rounded-3xl overflow-hidden text-left">
              <div className="p-4 border-b border-slate-100 flex justify-between items-center">
                <div>
                  <h3 className="text-xs font-black text-slate-800">
                    ตารางรายงานกิจกรรม PG ประจำสาขารายวัน (Full Report)
                  </h3>
                  <p className="text-[10px] text-slate-400 font-bold">
                    รวมรายละเอียด Target, สต๊อกสินค้าตาม SKU ที่พบในรายงาน,
                    ราคาและยอดขายคู่แข่งตาม SKU ในแคมเปญ และรูปภาพกิจกรรม (แยก 1
                    รูปต่อ 1 คอลัมน์)
                  </p>
                </div>
              </div>

              <div className="portal-table-wrap relative overflow-auto max-h-[70vh] border-t border-slate-200">
                <table className="w-full text-[10px] border-collapse min-w-[3200px]">
                  <thead className="sticky top-0 z-30 bg-slate-100 text-slate-600 font-black uppercase shadow-xs">
                    <tr className="border-b border-slate-200">
                      <th
                        rowSpan={2}
                        className="p-2 border-r border-slate-200 text-center sticky left-0 z-40 bg-slate-100 min-w-[50px] w-[50px]"
                      >
                        NO.
                      </th>
                      <th
                        rowSpan={2}
                        className="p-2 border-r border-blue-400 text-center sticky left-[50px] z-40 bg-blue-200 min-w-[160px] shadow-[2px_0_5px_-2px_rgba(0,0,0,0.1)]"
                      >
                        สาขา
                      </th>
                      {isAdmin && (
                        <th
                          rowSpan={2}
                          className="p-2 border-r border-slate-200 text-center bg-amber-100 text-amber-900 min-w-[70px] no-print"
                        >
                          จัดการ
                        </th>
                      )}
                      <th
                        rowSpan={2}
                        className="p-2 border-r border-blue-400 text-center bg-blue-200 min-w-[160px] shadow-[2px_0_5px_-2px_rgba(0,0,0,0.1)]"
                      >
                        พนักงาน
                      </th>
                      <th
                        rowSpan={2}
                        className="p-2 border-r border-blue-400 text-center bg-blue-200 min-w-[160px] shadow-[2px_0_5px_-2px_rgba(0,0,0,0.1)]"
                      >
                        วันที่
                      </th>
                      <th
                        rowSpan={2}
                        className="p-2 border-r border-blue-400 text-center bg-green-200 min-w-[160px] shadow-[2px_0_5px_-2px_rgba(0,0,0,0.1)]"
                      >
                        TARGET (แพ็ค)
                      </th>
                      <th
                        rowSpan={2}
                        className="p-2 border-r border-blue-400 text-center bg-green-200 min-w-[130px]"
                      >
                        รายได้เป้าหมาย (บาท)
                      </th>
                      <th
                        rowSpan={2}
                        className="p-2 border-r border-blue-400 text-center bg-green-200 min-w-[160px]"
                      >
                        โปรโมชัน
                      </th>

                      <th
                        colSpan={3}
                        className="p-2 border-r border-slate-200 text-center bg-blue-50/70 text-blue-900"
                      >
                        สถิติลูกค้า (FUNNEL)
                      </th>
                      <th
                        colSpan={activeReportProducts.length}
                        className="p-5 border-r border-slate-200 text-center bg-yellow-100/60"
                      >
                        STOCK ก่อนเริ่ม (P)
                      </th>
                      <th
                        colSpan={activeReportProducts.length}
                        className="p-2 border-r border-slate-200 text-center bg-emerald-100/60 text-emerald-900"
                      >
                        จำนวนขายจริง (รวมของแถม)
                      </th>
                      <th
                        colSpan={activeReportProducts.length}
                        className="p-5 border-r border-slate-200 text-center bg-yellow-100/60"
                      >
                        STOCK หลังเลิก (P)
                      </th>

                      <th
                        colSpan={activeReportProducts.length}
                        className="p-2 border-r border-slate-200 text-center bg-indigo-50/70 text-indigo-900"
                      >
                        ราคาขายหน้าร้าน
                      </th>
                      <th
                        colSpan={displayedCompetitorItems.length * 2}
                        className="p-2 border-r border-slate-200 text-center bg-rose-50/70 text-rose-900"
                      >
                        ข้อมูลคู่แข่ง (ราคา / ยอดขาย)
                      </th>

                      <th
                        rowSpan={2}
                        className="p-2 border-r border-slate-200 text-center min-w-[220px] max-w-[300px]"
                      >
                        FEEDBACK หน้าร้าน
                      </th>
                      <th
                        rowSpan={2}
                        className="p-2 border-r border-slate-200 text-center min-w-[200px] max-w-[280px]"
                      >
                        โปรคู่แข่ง
                      </th>

                      <th
                        rowSpan={2}
                        className="p-2 border-r border-slate-200 text-center min-w-[220px] max-w-[320px] bg-amber-100/80 text-amber-950 font-black"
                      >
                        หมายเหตุ
                      </th>

                      {/* --- บรรทัดบนของ Header รูปภาพ --- */}
                      <th
                        colSpan={TOTAL_PHOTO_COLS}
                        className="p-2 border-r border-slate-200 text-center bg-blue-100/80 text-blue-950 min-w-[1200px]"
                      >
                        📸 รูปภาพกิจกรรมหน้าร้าน & สต๊อกสินค้า (แยกรูปละ 1
                        คอลัมน์)
                      </th>
                    </tr>

                    <tr className="bg-slate-50 text-[9px] border-b border-slate-200 text-center">
                      <th className="p-1.5 border-r border-slate-200 bg-amber-50/40">
                        TRAFFIC
                      </th>
                      <th className="p-1.5 border-r border-slate-200 bg-amber-50/40">
                        APPROACH
                      </th>
                      <th className="p-1.5 border-r border-slate-200 bg-amber-50/40">
                        CLOSED
                      </th>

                      {/* Stock Before */}
                      {activeReportProducts.map((p) => (
                        <th
                          key={`sb_head_${p.barcode}`}
                          className={`p-5.0 border-r border-slate-200 ${p.bgClass}`}
                        >
                          {p.label}
                        </th>
                      ))}

                      {/* Sales Qty */}
                      {activeReportProducts.map((p) => (
                        <th
                          key={`sq_head_${p.barcode}`}
                          className={`p-5.0 border-r border-slate-200 ${p.bgClass}`}
                        >
                          {p.label}
                        </th>
                      ))}

                      {/* Stock After */}
                      {activeReportProducts.map((p) => (
                        <th
                          key={`sa_head_${p.barcode}`}
                          className={`p-5.0 border-r border-slate-200 ${p.bgClass}`}
                        >
                          {p.label}
                        </th>
                      ))}

                      {/* Our Prices */}
                      {activeReportProducts.map((p) => (
                        <th
                          key={`pr_head_${p.barcode}`}
                          className={`p-5.0 border-r border-slate-200 ${p.bgClass}`}
                        >
                          {p.label} (บ.)
                        </th>
                      ))}

                      {/* Competitor prices and sales */}
                      {displayedCompetitorItems.map((comp) => (
                        <React.Fragment key={`comp_head_${comp.key}`}>
                          <th
                            className={`p-2 border-r border-slate-200 min-w-[150px] max-w-[240px] ${comp.bgClass}`}
                          >
                            {comp.label} · ราคา
                          </th>
                          <th className="min-w-[110px] border-r border-slate-200 bg-rose-50/40 p-2">
                            {comp.label} · ขาย
                          </th>
                        </React.Fragment>
                      ))}

                      {/* --- บรรทัดล่างของ Header (กระจายหัวคอลัมน์ย่อยของรูปภาพ) --- */}
                      {PHOTO_COLUMNS_CONFIG.map((cat) =>
                        Array.from({ length: cat.max }).map((_, i) => (
                          <th
                            key={`${cat.key}_head_${i}`}
                            className="p-2 border-r border-slate-200 bg-blue-50/60 min-w-[85px] max-w-[100px] text-center text-[9px]"
                          >
                            {cat.label} {cat.max > 1 ? `#${i + 1}` : ""}
                          </th>
                        )),
                      )}
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100 font-medium text-slate-700 bg-white">
                    {filteredData.map((row, idx) => {
                      const photos = categorizePhotos(row.activityPhotos, row);
                      const accountName = getAccountName(
                        row.storeName,
                        row.storeCode,
                        row.account,
                      );
                      const isBigC = accountName === "Big C";
                      const safeStoreName =
                        row.storeName || row.storeCode || "ไม่ระบุสาขา";
                      const safeUserName =
                        row.userName || row.userId || "ไม่ระบุพนักงาน";
                      const safeReportDate =
                        row.reportDate || row.report_date || "ไม่ระบุวันที่";

                      const remarkDisplay =
                        row.remark ||
                        row.remark_store ||
                        row.remarkStore ||
                        row.remarks ||
                        row.note ||
                        row.notes ||
                        "";

                      return (
                        <tr
                          key={row.id || idx}
                          className="portal-table-row transition text-center"
                        >
                          <td className="p-2 border-r border-slate-200 font-bold text-slate-400 sticky left-0 z-20 bg-white min-w-[50px] w-[50px]">
                            {idx + 1}
                          </td>
                          <td className="p-2 border-r border-slate-200 font-black text-slate-800 text-left sticky left-[50px] z-20 bg-white min-w-[160px] shadow-[2px_0_5px_-2px_rgba(0,0,0,0.1)]">
                            {safeStoreName}
                          </td>

                          {isAdmin && (
                            <td className="p-2 border-r border-slate-200 text-center no-print">
                              <button
                                onClick={() => handleEditRow(row)}
                                className="px-2 py-1 bg-amber-500 hover:bg-amber-600 text-white font-bold rounded text-[9px] transition cursor-pointer flex items-center gap-1 mx-auto"
                                title="แก้ไขรายงานแถวนี้"
                              >
                                <Edit3 size={11} /> แก้ไข
                              </button>
                            </td>
                          )}

                          <td className="p-2 border-r border-slate-200 text-left font-medium text-slate-600">
                            {safeUserName}
                          </td>
                          <td className="p-2 border-r border-slate-200 font-mono">
                            {safeReportDate}
                          </td>
                          <td className="p-2 border-r border-slate-200 font-mono font-extrabold text-slate-700 bg-emerald-50/30">
                            {row.targetPacks ?? "-"}
                          </td>
                          <td className="p-2 border-r border-slate-200 font-mono font-extrabold text-slate-700 bg-emerald-50/30">
                            {row.targetRevenue
                              ? Number(row.targetRevenue).toLocaleString(
                                  "th-TH",
                                )
                              : "-"}
                          </td>
                          <td className="p-2 border-r border-slate-200 text-left font-medium text-slate-600">
                            {row.targetPromotionName || "-"}
                          </td>

                          {/* Funnel */}
                          <td className="p-2 border-r border-slate-200 font-mono">
                            {row.traffic}
                          </td>
                          <td className="p-2 border-r border-slate-200 font-mono text-blue-600 font-bold">
                            {row.approach}
                          </td>
                          <td className="p-2 border-r border-slate-200 font-mono text-emerald-600 font-bold">
                            {row.closedSales}
                          </td>

                          {/* Stock Before */}
                          {activeReportProducts.map((prod) => {
                            const info = getProductInfo(
                              row,
                              prod.barcode,
                              isBigC,
                            );
                            return (
                              <td
                                key={`sb_${prod.barcode}`}
                                className="p-2 border-r border-slate-200 font-mono bg-slate-50/50"
                              >
                                {info.stockBefore}
                              </td>
                            );
                          })}

                          {/* Sales Qty */}
                          {activeReportProducts.map((prod) => {
                            const info = getProductInfo(
                              row,
                              prod.barcode,
                              isBigC,
                            );
                            return (
                              <td
                                key={`sq_${prod.barcode}`}
                                className="p-2 border-r border-slate-200 font-mono font-black text-emerald-700 bg-emerald-100/60"
                              >
                                {info.salesQty !== "-" &&
                                Number(info.salesQty) > 0
                                  ? `+${info.salesQty}`
                                  : info.salesQty}
                                {typeof info.salesQty === "number" &&
                                  info.targetCreditedQty !== undefined &&
                                  Number(info.targetCreditedQty) !==
                                    Number(info.salesQty) && (
                                    <span className="block text-[8px] font-bold text-sky-700">
                                      Target:{" "}
                                      {Number(
                                        info.targetCreditedQty,
                                      ).toLocaleString("th-TH", {
                                        maximumFractionDigits: 2,
                                      })}
                                    </span>
                                  )}
                              </td>
                            );
                          })}

                          {/* Stock After */}
                          {activeReportProducts.map((prod) => {
                            const info = getProductInfo(
                              row,
                              prod.barcode,
                              isBigC,
                            );
                            return (
                              <td
                                key={`sa_${prod.barcode}`}
                                className="p-2 border-r border-slate-200 bg-amber-50/40"
                              >
                                {renderStockCell(info.stockAfter)}
                              </td>
                            );
                          })}

                          {/* Prices Our */}
                          {activeReportProducts.map((prod) => {
                            const info = getProductInfo(
                              row,
                              prod.barcode,
                              isBigC,
                            );
                            return (
                              <td
                                key={`pr_${prod.barcode}`}
                                className="p-2 border-r border-slate-200 font-mono font-black text-indigo-700 bg-indigo-50/60"
                              >
                                {info.priceOur !== "-"
                                  ? `${info.priceOur}฿`
                                  : "-"}
                              </td>
                            );
                          })}

                          {/* Competitor Prices (15 Columns) */}
                          {displayedCompetitorItems.map((comp) => {
                            const price =
                              comp.source === "campaign"
                                ? getCampaignCompetitorPrice(
                                    row,
                                    comp.barcode || "",
                                  )
                                : getCompetitorVal(row, comp.key);
                            const sales =
                              comp.source === "campaign"
                                ? getCampaignCompetitorSalesQty(
                                    row,
                                    comp.barcode || "",
                                  )
                                : "-";
                            return (
                              <React.Fragment key={`comp_${comp.key}`}>
                                <td className="border-r border-slate-200 bg-rose-50/50 p-2 font-mono font-black text-rose-700">
                                  {price !== "-" ? `${price}฿` : "-"}
                                </td>
                                <td className="border-r border-slate-200 bg-orange-50/40 p-2 font-mono font-black text-orange-700">
                                  {sales}
                                </td>
                              </React.Fragment>
                            );
                          })}

                          {/* Text Feedback & Promo */}
                          <td
                            className="p-2 border-r border-slate-200 text-left text-slate-600 min-w-[220px] max-w-[300px] whitespace-normal break-words leading-tight"
                            title={row.feedback || ""}
                          >
                            {row.feedback || "-"}
                          </td>
                          <td
                            className="p-2 border-r border-slate-200 text-left text-rose-600 min-w-[200px] max-w-[280px] whitespace-normal break-words leading-tight"
                            title={row.competitorPromo || ""}
                          >
                            {row.competitorPromo || "-"}
                          </td>

                          {/* Remark */}
                          <td
                            className="p-2 border-r border-slate-200 text-left text-amber-900 bg-amber-50/30 min-w-[220px] max-w-[320px] whitespace-normal break-words leading-tight font-medium"
                            title={remarkDisplay}
                          >
                            {remarkDisplay || "-"}
                          </td>

                          {/* 📸 Photo Columns (Splitting photos across dedicated columns) */}
                          {PHOTO_COLUMNS_CONFIG.map((cat) => {
                            const categoryPhotos =
                              photos[cat.key as keyof typeof photos] || [];
                            return Array.from({ length: cat.max }).map(
                              (_, i) => {
                                const photo = categoryPhotos[i];
                                return (
                                  <td
                                    key={`${cat.key}_col_${i}`}
                                    className="p-1.5 border-r border-slate-200 text-center min-w-[90px] max-w-[120px] bg-blue-50/20 align-middle"
                                  >
                                    {photo ? (
                                      renderPhotoCell(
                                        [photo],
                                        `${cat.label} ${i + 1}`,
                                      )
                                    ) : (
                                      <span className="text-slate-300 font-mono text-[10px]">
                                        -
                                      </span>
                                    )}
                                  </td>
                                );
                              },
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* 🛠️ MODAL สำหรับ ADMIN บันทึก/แก้ไข รายงานย้อนหลัง + แนบรูปภาพ */}
      {isAdmin && isEditModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 overflow-hidden no-print">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-5xl h-[calc(100vh-1.5rem)] max-h-[calc(100vh-1.5rem)] flex flex-col overflow-hidden">
            <div className="bg-slate-800 text-white p-4 flex justify-between items-center shrink-0">
              <h3 className="font-bold text-sm flex items-center gap-2">
                <Edit3 size={16} className="text-amber-400" />
                {editForm.id
                  ? `แก้ไขรายงานกิจกรรม (ID: ${editForm.id})`
                  : "คีย์รายงานกิจกรรมย้อนหลัง (Admin)"}
              </h3>
              <button
                onClick={() => setIsEditModalOpen(false)}
                className="p-1 hover:bg-slate-700 rounded-lg text-slate-300 transition cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form
              onSubmit={handleSaveByAdmin}
              className="p-4 sm:p-6 space-y-5 min-h-0 flex-1 overflow-y-auto overscroll-contain text-xs"
            >
              {/* 1. ข้อมูลทั่วไป & เลือกรอบโปรโมชั่น */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 bg-slate-50 p-3 rounded-xl border border-slate-200">
                <div>
                  <label className="block font-bold mb-1 text-slate-700">
                    วันที่รายงาน:
                  </label>
                  <input
                    type="date"
                    value={editForm.reportDate}
                    onChange={(e) =>
                      setEditForm({ ...editForm, reportDate: e.target.value })
                    }
                    className="w-full border p-2 rounded-lg font-mono font-bold bg-white"
                    required
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1 text-slate-700">
                    พนักงาน (PG):
                  </label>
                  <select
                    value={editForm.userId}
                    onChange={(e) =>
                      setEditForm({
                        ...editForm,
                        userId: e.target.value,
                        storeCode: "",
                      })
                    }
                    className="w-full border p-2 rounded-lg font-bold bg-white"
                    required
                  >
                    <option value="">-- เลือกพนักงาน --</option>
                    {allUserOptions.map(([id, name]) => (
                      <option key={id} value={id}>
                        {name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold mb-1 text-slate-700">
                    สาขา:
                  </label>
                  <select
                    value={editForm.storeCode}
                    onChange={(e) =>
                      setEditForm({ ...editForm, storeCode: e.target.value })
                    }
                    className="w-full border p-2 rounded-lg font-bold bg-white"
                    required
                    disabled={loadingAdminStores || !editForm.userId}
                  >
                    <option value="">
                      {loadingAdminStores
                        ? "กำลังโหลดร้านค้า..."
                        : adminStoreOptions.length
                          ? "-- เลือกสาขา --"
                          : "-- ไม่มีร้านค้าที่ผูกกับพนักงาน --"}
                    </option>
                    {editForm.storeCode &&
                      !adminStoreOptions.some(
                        ([code]) => code === String(editForm.storeCode),
                      ) && (
                        <option value={editForm.storeCode}>
                          {allStoreOptions.find(
                            ([code]) => code === String(editForm.storeCode),
                          )?.[1] || editForm.storeCode}{" "}
                          ({editForm.storeCode})
                        </option>
                      )}
                    {adminStoreOptions.map(([code, name]) => (
                      <option key={code} value={code}>
                        {name} ({code})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold mb-1 text-amber-900">
                    รอบโปรโมชั่น:
                  </label>
                  <select
                    value={editForm.promotionId}
                    onChange={(e) =>
                      setEditForm((current: any) => ({
                        ...current,
                        promotionId: e.target.value,
                        promotionGiftGiven: {},
                        promotionGiftReceivedQuantities: {},
                        competitorPrices: {},
                        compCellox: 0,
                        compKleenex: 0,
                        compPaseo: 0,
                        products: (Array.isArray(current.products)
                          ? current.products
                          : []
                        ).filter(
                          (product: any) =>
                            String(product.item_scope || "").toUpperCase() !==
                            "COMPETITOR",
                        ),
                      }))
                    }
                    className="w-full border p-2 rounded-lg font-bold bg-amber-50 text-slate-800"
                  >
                    <option value="">-- ไม่ระบุ / ตามวัน --</option>
                    {promotions.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.campaign_title ||
                          p.title ||
                          p.name ||
                          `รอบ #${p.id}`}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {selectedEditPromotion?.track_gift_inventory &&
                selectedEditPromotion.gift_items?.length > 0 && (
                  <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50/60 p-3">
                    <div className="flex flex-col gap-2 border-b border-amber-200/60 pb-2 sm:flex-row sm:items-end sm:justify-between">
                      <span className="font-bold text-amber-900">
                        🎁 บันทึกของแถมที่แจกและรับเข้า
                      </span>
                      <label className="font-bold text-slate-600 sm:w-52">
                        วันที่รับของแถม
                        <input
                          type="date"
                          value={editForm.promotionGiftReceivedDate}
                          onChange={(event) =>
                            setEditForm({
                              ...editForm,
                              promotionGiftReceivedDate: event.target.value,
                            })
                          }
                          className="mt-1 w-full rounded-lg border border-amber-200 bg-white p-2 font-mono text-xs"
                        />
                      </label>
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {selectedEditPromotion.gift_items.map((gift: any) => (
                        <div
                          key={gift.key}
                          className="rounded-lg border border-amber-200 bg-white p-2.5 font-bold text-slate-700"
                        >
                          <span className="mb-1 block text-[11px]">
                            {gift.name}
                          </span>
                          <span className="mb-1 block text-[9px] font-medium text-slate-500">
                            {gift.source_type === "STORE_PICKUP"
                              ? "ของแถมหยิบหน้าร้าน"
                              : "ของแถมส่งเข้าจากบริษัท"}
                          </span>
                          <div className="grid grid-cols-2 gap-2">
                            <label className="text-[10px] text-slate-600">
                              จำนวนแจก
                              <input
                                type="number"
                                min="0"
                                step="1"
                                value={
                                  editForm.promotionGiftGiven?.[gift.key] ?? ""
                                }
                                onChange={(event) =>
                                  setEditForm({
                                    ...editForm,
                                    promotionGiftGiven: {
                                      ...(editForm.promotionGiftGiven || {}),
                                      [gift.key]: event.target.value,
                                    },
                                  })
                                }
                                className="mt-1 w-full rounded-lg border border-amber-200 bg-amber-50/50 p-2 font-mono text-xs"
                                placeholder="จำนวนชิ้น"
                              />
                            </label>
                            <label className="text-[10px] text-slate-600">
                              จำนวนรับเข้า
                              <input
                                type="number"
                                min="0"
                                step="1"
                                value={
                                  editForm.promotionGiftReceivedQuantities?.[
                                    gift.key
                                  ] ?? ""
                                }
                                onChange={(event) =>
                                  setEditForm({
                                    ...editForm,
                                    promotionGiftReceivedQuantities: {
                                      ...(editForm.promotionGiftReceivedQuantities ||
                                        {}),
                                      [gift.key]: event.target.value,
                                    },
                                  })
                                }
                                className="mt-1 w-full rounded-lg border border-amber-200 bg-white p-2 font-mono text-xs"
                                placeholder="จำนวนชิ้น"
                              />
                            </label>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

              {/* 2. สถิติ Funnel */}
              <div className="p-3 bg-blue-50/50 rounded-xl border border-blue-100">
                <span className="font-bold text-blue-900 block mb-2">
                  📊 สถิติลูกค้า (Funnel)
                </span>
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-slate-600 font-bold mb-1">
                      Traffic (เดินผ่าน)
                    </label>
                    <input
                      type="number"
                      value={editForm.traffic}
                      onChange={(e) =>
                        setEditForm({ ...editForm, traffic: e.target.value })
                      }
                      className="w-full border p-2 rounded-lg font-mono bg-white font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 font-bold mb-1">
                      Approach (ทักทาย)
                    </label>
                    <input
                      type="number"
                      value={editForm.approach}
                      onChange={(e) =>
                        setEditForm({ ...editForm, approach: e.target.value })
                      }
                      className="w-full border p-2 rounded-lg font-mono bg-white font-bold text-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 font-bold mb-1">
                      Closed Sales (ปิดการขาย)
                    </label>
                    <input
                      type="number"
                      value={editForm.closedSales}
                      onChange={(e) =>
                        setEditForm({
                          ...editForm,
                          closedSales: e.target.value,
                        })
                      }
                      className="w-full border p-2 rounded-lg font-mono bg-white font-bold text-emerald-600"
                    />
                  </div>
                </div>
              </div>

              {/* 3. ยอดขาย สต๊อก และราคาขายสินค้าจาก catalog */}
              <div className="p-3 bg-emerald-50/50 rounded-xl border border-emerald-100 space-y-3">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <span className="font-bold text-emerald-900 block">
                    📦 ยอดขาย สต๊อก และราคาขายสินค้าทั้งหมด
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[10px] bg-emerald-100 text-emerald-800 font-bold px-2 py-0.5 rounded-full">
                      {adminEditProducts.length} SKU
                    </span>
                    <select
                      value={selectedAdminProductBarcode}
                      onChange={(event) =>
                        setSelectedAdminProductBarcode(event.target.value)
                      }
                      className="min-w-0 flex-1 rounded-lg border border-emerald-200 bg-white p-2 text-[10px] font-bold sm:w-64 sm:flex-none"
                    >
                      <option value="">เลือกสินค้าเพื่อเพิ่ม</option>
                      {availableAdminProducts.map((product) => (
                        <option key={product.barcode} value={product.barcode}>
                          {product.label} ({product.barcode})
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={handleAddAdminProduct}
                      disabled={!selectedAdminProductBarcode}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-2 text-[10px] font-bold text-white transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <PlusCircle size={13} /> เพิ่มสินค้า
                    </button>
                  </div>
                </div>

                <div className="space-y-2 pr-1">
                  {adminEditProducts.map((prod) => {
                    // Helper ดึงค่า
                    const getProdVal = (
                      field:
                        | "stockBefore"
                        | "salesQty"
                        | "stockAfter"
                        | "priceOur",
                    ) => {
                      if (Array.isArray(editForm.products)) {
                        const found = editForm.products.find(
                          (product: any) =>
                            String(product.barcode || "").trim() ===
                            String(prod.barcode || "").trim(),
                        );
                        const databaseField = {
                          stockBefore: "stock_before",
                          salesQty: "sales_qty",
                          stockAfter: "stock_after",
                          priceOur: "price_our",
                        }[field];
                        if (found && found[field] !== undefined)
                          return found[field];
                        if (found && found[databaseField] !== undefined)
                          return found[databaseField];
                      }
                      if (prod.barcode === "8858678423339") {
                        if (field === "stockBefore")
                          return editForm.stockBeforeGreen ?? "";
                        if (field === "salesQty")
                          return editForm.salesGreen ?? "";
                        if (field === "stockAfter")
                          return editForm.stockAfterGreen ?? "";
                        if (field === "priceOur")
                          return editForm.priceGreen ?? 150;
                      }
                      if (prod.barcode === "8858678423681") {
                        if (field === "stockBefore")
                          return editForm.stockBeforeBlue ?? "";
                        if (field === "salesQty")
                          return editForm.salesBlue ?? "";
                        if (field === "stockAfter")
                          return editForm.stockAfterBlue ?? "";
                        if (field === "priceOur")
                          return editForm.priceBlue ?? 142;
                      }
                      if (prod.barcode === "8858678422875") {
                        if (field === "stockBefore")
                          return editForm.stockBeforeOrange ?? "";
                        if (field === "salesQty")
                          return editForm.salesOrange ?? "";
                        if (field === "stockAfter")
                          return editForm.stockAfterOrange ?? "";
                        if (field === "priceOur")
                          return editForm.priceOrange ?? 100;
                      }
                      return editForm[`${field}_${prod.barcode}`] ?? "";
                    };

                    // Helper บันทึกค่า
                    const setProdVal = (field: string, val: any) => {
                      let updated = { ...editForm };
                      if (prod.barcode === "8858678423339") {
                        if (field === "stockBefore")
                          updated.stockBeforeGreen = val;
                        if (field === "salesQty") updated.salesGreen = val;
                        if (field === "stockAfter")
                          updated.stockAfterGreen = val;
                        if (field === "priceOur") updated.priceGreen = val;
                      } else if (prod.barcode === "8858678423681") {
                        if (field === "stockBefore")
                          updated.stockBeforeBlue = val;
                        if (field === "salesQty") updated.salesBlue = val;
                        if (field === "stockAfter")
                          updated.stockAfterBlue = val;
                        if (field === "priceOur") updated.priceBlue = val;
                      } else if (prod.barcode === "8858678422875") {
                        if (field === "stockBefore")
                          updated.stockBeforeOrange = val;
                        if (field === "salesQty") updated.salesOrange = val;
                        if (field === "stockAfter")
                          updated.stockAfterOrange = val;
                        if (field === "priceOur") updated.priceOrange = val;
                      }

                      updated[`${field}_${prod.barcode}`] = val;

                      let prods = Array.isArray(updated.products)
                        ? [...updated.products]
                        : [];
                      const databaseField =
                        (
                          {
                            stockBefore: "stock_before",
                            salesQty: "sales_qty",
                            stockAfter: "stock_after",
                            priceOur: "price_our",
                          } as Record<string, string>
                        )[field] || field;
                      const idx = prods.findIndex(
                        (product: any) =>
                          String(product.barcode || "").trim() ===
                          String(prod.barcode || "").trim(),
                      );
                      if (idx >= 0) {
                        prods[idx] = {
                          ...prods[idx],
                          [field]: val,
                          [databaseField]: val,
                        };
                      } else {
                        prods.push({
                          barcode: prod.barcode,
                          descriptions: prod.label,
                          item_scope: "OUR",
                          [field]: val,
                          [databaseField]: val,
                        });
                      }
                      updated.products = prods;

                      setEditForm(updated);
                    };

                    return (
                      <div
                        key={prod.barcode}
                        className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-white p-2 rounded-lg border border-slate-200 hover:border-emerald-300 transition"
                      >
                        <div className="sm:col-span-4">
                          <span className="font-bold text-slate-800 block text-[11px] leading-tight">
                            {prod.label}
                          </span>
                          <span className="text-[9px] font-mono text-slate-400">
                            {prod.barcode}
                          </span>
                        </div>
                        <div className="sm:col-span-2">
                          <label className="text-[9px] text-slate-500 block font-bold">
                            Stock เริ่ม
                          </label>
                          <input
                            type="number"
                            value={getProdVal("stockBefore")}
                            onChange={(e) =>
                              setProdVal("stockBefore", e.target.value)
                            }
                            className="w-full border p-1 rounded font-mono text-xs"
                            placeholder="0"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="text-[9px] text-slate-500 block font-bold">
                            ยอดขาย (แพ็ค)
                          </label>
                          <input
                            type="number"
                            value={getProdVal("salesQty")}
                            onChange={(e) =>
                              setProdVal("salesQty", e.target.value)
                            }
                            className="w-full border p-1 rounded font-mono text-xs text-emerald-600 font-bold bg-emerald-50/30"
                            placeholder="0"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="text-[9px] text-slate-500 block font-bold">
                            Stock หลังเลิก
                          </label>
                          <input
                            type="number"
                            value={getProdVal("stockAfter")}
                            onChange={(e) =>
                              setProdVal("stockAfter", e.target.value)
                            }
                            className="w-full border p-1 rounded font-mono text-xs"
                            placeholder="0"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="text-[9px] text-slate-500 block font-bold">
                            ราคาขาย (บาท)
                          </label>
                          <input
                            type="number"
                            value={getProdVal("priceOur")}
                            onChange={(e) =>
                              setProdVal("priceOur", e.target.value)
                            }
                            className="w-full border p-1 rounded font-mono text-xs font-bold text-slate-700"
                            placeholder="บาท"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 4. รูปภาพสินค้าคู่แข่ง */}
              {Array.isArray(editForm.products) &&
                editForm.products.some(
                  (product: any) =>
                    String(product.item_scope || "").toUpperCase() ===
                    "COMPETITOR",
                ) && (
                  <div className="p-3 bg-orange-50/50 rounded-xl border border-orange-100 space-y-3">
                    <span className="font-bold text-orange-900 flex items-center gap-1.5">
                      <ImageIcon size={15} className="text-orange-600" />
                      📸 รูปภาพสินค้าคู่แข่ง (สินค้า / เชลฟ์ / สแกนสต๊อก)
                    </span>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {editForm.products
                        .filter(
                          (product: any) =>
                            String(product.item_scope || "").toUpperCase() ===
                            "COMPETITOR",
                        )
                        .map((product: any) => {
                          const barcode = String(product.barcode || "").trim();
                          const photoFields = [
                            { field: "img_product", label: "1. สินค้า" },
                            { field: "img_shelf", label: "2. เชลฟ์" },
                            {
                              field: "img_stock_scanner",
                              label: "3. สแกนสต๊อก",
                            },
                          ] as const;

                          return (
                            <div
                              key={barcode}
                              className="rounded-lg border border-orange-100 bg-white p-2.5"
                            >
                              <p className="truncate text-[11px] font-bold text-slate-800">
                                {product.descriptions || barcode}
                              </p>
                              <p className="mb-2 font-mono text-[9px] text-slate-400">
                                {barcode}
                              </p>
                              <div className="grid grid-cols-3 gap-2">
                                {photoFields.map(({ field, label }) => {
                                  const photo = product[field] || "";
                                  return (
                                    <div key={field} className="relative">
                                      <label className="flex h-20 cursor-pointer flex-col items-center justify-center overflow-hidden rounded-md border border-dashed border-slate-300 bg-slate-50 text-[9px] font-bold text-slate-600">
                                        {photo ? (
                                          <img
                                            src={photo}
                                            alt={`${product.descriptions || barcode} ${label}`}
                                            className="h-12 w-full object-cover"
                                          />
                                        ) : (
                                          <Upload
                                            size={14}
                                            className="mb-1 text-slate-400"
                                          />
                                        )}
                                        <span className="truncate px-1">
                                          {label}
                                        </span>
                                        <input
                                          type="file"
                                          accept="image/*"
                                          className="sr-only"
                                          onChange={(event) => {
                                            void handleCompetitorProductPhotoUpload(
                                              barcode,
                                              field,
                                              event.target.files?.[0] || null,
                                            );
                                            event.target.value = "";
                                          }}
                                        />
                                      </label>
                                      {photo && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setEditForm((current: any) => ({
                                              ...current,
                                              products: current.products.map(
                                                (item: any) =>
                                                  String(
                                                    item.barcode || "",
                                                  ).trim() === barcode
                                                    ? { ...item, [field]: "" }
                                                    : item,
                                              ),
                                            }))
                                          }
                                          className="absolute -right-1 -top-1 rounded-full bg-rose-600 p-0.5 text-white shadow-xs"
                                          title={`ลบ${label}`}
                                        >
                                          <X size={10} />
                                        </button>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })}
                    </div>
                  </div>
                )}

              {/* 5. ราคาขายสินค้าคู่แข่ง (ครบทั้ง 15 รายการ) */}
              <div className="p-3 bg-rose-50/50 rounded-xl border border-rose-100 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-rose-900 block">
                    🏷️ ราคาขายสินค้าคู่แข่งหน้าร้านตามรอบโปรโมชั่น
                  </span>
                  <span className="text-[10px] bg-rose-100 text-rose-800 font-bold px-2 py-0.5 rounded-full">
                    {selectedEditCompetitorItems.length} Items
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2 pr-1">
                  {selectedEditCompetitorItems.length === 0 && (
                    <p className="col-span-full rounded-lg border border-rose-100 bg-white p-3 text-center text-slate-500">
                      {editForm.promotionId
                        ? "รอบโปรโมชั่นนี้ไม่มีรายการสินค้าคู่แข่ง"
                        : "กรุณาเลือกรอบโปรโมชั่นเพื่อแสดงรายการสินค้า"}
                    </p>
                  )}
                  {selectedEditCompetitorItems.map((comp) => {
                    const getCompVal = () => {
                      if (
                        editForm.competitorPrices &&
                        editForm.competitorPrices[comp.key] !== undefined
                      ) {
                        return editForm.competitorPrices[comp.key];
                      }
                      const savedProduct = (editForm.products || []).find(
                        (product: any) =>
                          String(product.barcode || "").trim() === comp.key &&
                          String(product.item_scope || "").toUpperCase() ===
                            "COMPETITOR",
                      );
                      return savedProduct?.competitor_price ?? "";
                    };

                    const setCompVal = (val: any) => {
                      setEditForm((current: any) => {
                        const products = Array.isArray(current.products)
                          ? [...current.products]
                          : [];
                        const productIndex = products.findIndex(
                          (product: any) =>
                            String(product.barcode || "").trim() === comp.key &&
                            String(product.item_scope || "").toUpperCase() ===
                              "COMPETITOR",
                        );
                        const productData = {
                          barcode: comp.key,
                          descriptions: comp.label,
                          item_scope: "COMPETITOR",
                          competitor_price: val,
                        };
                        if (productIndex >= 0) {
                          products[productIndex] = {
                            ...products[productIndex],
                            ...productData,
                          };
                        } else {
                          products.push(productData);
                        }

                        return {
                          ...current,
                          competitorPrices: {
                            ...(current.competitorPrices || {}),
                            [comp.key]: val,
                          },
                          products,
                        };
                      });
                    };

                    return (
                      <div
                        key={comp.key}
                        className="bg-white p-2 rounded-lg border border-slate-200"
                      >
                        <label
                          className="block text-[9px] font-bold text-slate-700 truncate mb-1"
                          title={comp.label}
                        >
                          {comp.label}
                        </label>
                        <input
                          type="number"
                          value={getCompVal()}
                          onChange={(e) => setCompVal(e.target.value)}
                          className="w-full border p-1 rounded font-mono text-xs text-rose-600 font-bold"
                          placeholder="บาท"
                        />
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 5. 📸 ส่วนอัปโหลดรูปภาพกิจกรรมหน้าร้าน */}
              <div className="p-3 bg-purple-50/50 rounded-xl border border-purple-100 space-y-3">
                <span className="font-bold text-purple-900 flex items-center gap-1.5">
                  <ImageIcon size={15} className="text-purple-600" />
                  📸 อัปโหลดรูปภาพกิจกรรมหน้าร้าน (Admin)
                </span>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {[
                    { key: "staffHolding", label: "1. พนักงานถือสินค้า" },
                    {
                      key: "customerBasket",
                      label: "2. ถ่ายคู่กับลูกค้า/ตะกร้า",
                    },
                    { key: "atmosphere", label: "3. บรรยากาศหน้าร้าน" },
                    { key: "product", label: "4. รูปสินค้า" },
                    { key: "shelf", label: "5. รูปเชลฟ์ชั้นวาง" },
                    { key: "stockScanner", label: "6. รูปสแกนสต๊อก" },
                  ].map((field) => {
                    const k = field.key as keyof typeof photoFiles;
                    return (
                      <div
                        key={k}
                        className="bg-white p-2.5 rounded-lg border border-slate-200"
                      >
                        <span className="font-bold text-slate-700 block mb-1.5 text-[11px]">
                          {field.label}
                        </span>

                        <div className="flex flex-wrap gap-1.5 mb-2">
                          {photoFiles[k].map((url, imgIdx) => (
                            <div key={imgIdx} className="relative group">
                              <img
                                src={url}
                                alt={field.label}
                                className="w-10 h-10 object-cover rounded-lg border border-slate-200"
                              />
                              <button
                                type="button"
                                onClick={() => removePhoto(k, imgIdx)}
                                className="absolute -top-1 -right-1 bg-rose-600 text-white rounded-full p-0.5 shadow-xs cursor-pointer"
                              >
                                <X size={10} />
                              </button>
                            </div>
                          ))}
                        </div>

                        <label className="flex items-center justify-center gap-1 py-1.5 px-2 bg-slate-50 hover:bg-slate-100 text-slate-600 border border-dashed border-slate-300 rounded-lg cursor-pointer transition text-[10px] font-bold">
                          <Upload size={12} />
                          <span>เพิ่มรูปภาพ</span>
                          <input
                            type="file"
                            accept="image/*"
                            multiple
                            onChange={(e) =>
                              handleFileUpload(k, e.target.files)
                            }
                            className="hidden"
                          />
                        </label>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 6. ข้อความเพิ่มเติม / Feedback / หมายเหตุ */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold mb-1 text-slate-700">
                    Feedback หน้าร้าน:
                  </label>
                  <textarea
                    rows={2}
                    value={editForm.feedback}
                    onChange={(e) =>
                      setEditForm({ ...editForm, feedback: e.target.value })
                    }
                    className="w-full border p-2 rounded-lg bg-white"
                    placeholder="เสียงตอบรับจากลูกค้าหรือหน้าร้าน..."
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1 text-slate-700">
                    โปรโมชันคู่แข่ง:
                  </label>
                  <textarea
                    rows={2}
                    value={editForm.competitorPromo}
                    onChange={(e) =>
                      setEditForm({
                        ...editForm,
                        competitorPromo: e.target.value,
                      })
                    }
                    className="w-full border p-2 rounded-lg bg-white"
                    placeholder="รายละเอียดโปรโมชันคู่แข่ง..."
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1 text-slate-700">
                    หมายเหตุ:
                  </label>
                  <textarea
                    rows={2}
                    value={editForm.remark}
                    onChange={(e) =>
                      setEditForm({ ...editForm, remark: e.target.value })
                    }
                    className="w-full border p-2 rounded-lg bg-amber-50/50 font-medium"
                    placeholder="หมายเหตุเพิ่มเติม..."
                  />
                </div>
              </div>

              <div className="pt-3 border-t flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsEditModalOpen(false)}
                  className="px-4 py-2 border rounded-xl hover:bg-slate-100 font-bold cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={savingAdmin}
                  className="px-5 py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-xl font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Save size={14} />
                  {savingAdmin ? "กำลังบันทึก..." : "บันทึกข้อมูล"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* FOOTER BAR */}
      <footer className="bg-blue-400 border-t border-slate-200 mt-12 py-6 no-print text-slate-600">
        <div className="max-w-[98%] sm:max-w-[96%] mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <img
              src="/rvp.png"
              alt="Riverpro Intertrade Logo"
              className="h-7 w-auto object-contain"
              onError={(e: any) => {
                e.target.onerror = null;
                e.target.style.display = "none";
              }}
            />
            <div>
              <p className="font-black text-xs text-slate-800">
                FBMBD CONTROLLER
              </p>
              <p className="text-[10px] text-white font-medium">
                Niwat Wiyasing
              </p>
              <p className="text-[10px] text-white font-medium">
                Niwat_wiy@riverpro.co.th
              </p>
              <p className="text-[10px] text-white font-medium">
                ระบบรายงานกิจกรรมพนักงาน PG หน้าร้าน & การตลาด
              </p>
            </div>
          </div>

          <div className="text-[11px] text-white text-center sm:text-right font-medium">
            © {new Date().getFullYear()} Riverpro Intertrade Co., Ltd. All
            Rights Reserved.
          </div>
        </div>
      </footer>
    </div>
  );
}
