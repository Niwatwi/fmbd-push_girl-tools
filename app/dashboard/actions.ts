"use server";

import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { normalizeCompetitorPrices } from "@/utils/competitor-prices";
import {
  getUserSession,
  requireAdminSession,
  requireUserOrAdminSession,
} from "@/utils/auth";
import { requireKoeAccess } from "@/utils/koe-access";
import { getMonthlyWageByLogId } from "@/utils/attendance-wages";
import {
  normalizeTargetScopeType,
  findApplicableTarget,
  getApplicableTargetPromotionIds,
  matchesPromotionTarget,
} from "@/utils/target-scope";
import { matchesPromotionStaffGroup } from "@/utils/promotion-matching";
import {
  aggregateCommissionPlanReports,
  allocateCommissionByStore,
} from "@/utils/commission-plan-pooling";
import {
  calculatePromotionCommission,
  type CommissionResult,
} from "@/utils/commission-calculation";
import {
  getCurrentPromotionCreditFactor,
  resolveCommissionPlanSettings,
} from "@/utils/commission-plan-current-settings";
import {
  recordMonthlyTargetProgress,
  type MonthlyTargetProgress,
} from "@/utils/monthly-target-progress";
import { deduplicateStoresByCode } from "@/utils/unique-stores";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
function getServerDatabase() {
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceKey)
    throw new Error("ระบบยังไม่ได้ตั้งค่าฐานข้อมูลฝั่งเซิร์ฟเวอร์");
  return createSupabaseClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

async function getClientInstance() {
  if (!(await getUserSession())) throw new Error("กรุณาเข้าสู่ระบบ");
  return getServerDatabase();
}

async function requireDashboardUserAccess(userId: number) {
  if (!Number.isSafeInteger(userId) || userId <= 0)
    throw new Error("ไม่พบข้อมูลพนักงานที่ต้องการดู");
  const session = await getUserSession();
  if (!session) throw new Error("กรุณาเข้าสู่ระบบ");
  if (
    session.role === "admin" ||
    session.role === "dev" ||
    session.id === userId
  )
    return;
  if (session.role !== "koe")
    throw new Error("กรุณาเข้าสู่ระบบด้วยบัญชีที่ได้รับอนุญาต");

  const { database, areas } = await requireKoeAccess();
  const { data: target, error } = await database
    .from("user_profiles")
    .select("id, area, company_tag, is_active")
    .eq("id", userId)
    .maybeSingle();
  if (error) throw new Error("ตรวจสอบสิทธิ์ดูผลงานไม่สำเร็จ");
  const companyTag = String(target?.company_tag || "")
    .trim()
    .toUpperCase();
  if (
    !target ||
    target.is_active !== true ||
    !areas.includes(String(target.area || "").trim()) ||
    !["BA", "BA_CHEER", "SURVEYOR"].includes(companyTag)
  ) {
    throw new Error("ไม่มีสิทธิ์ดูผลงานพนักงาน Area นี้");
  }
}

async function getAdminClientInstance() {
  await requireAdminSession();
  return getServerDatabase();
}

async function getCustomerPortalClientInstance() {
  const session = await getUserSession();
  if (!session) throw new Error("กรุณาเข้าสู่ระบบก่อนดูรายงาน");
  if (
    session.role !== "admin" &&
    String(session.company_tag || "")
      .trim()
      .toUpperCase() !== "CUSTOMER"
  ) {
    throw new Error("บัญชีนี้ไม่มีสิทธิ์เข้าดูรายงานลูกค้า");
  }
  return getServerDatabase();
}

export async function getCustomerPortalAdminAccess() {
  const session = await getUserSession();
  return session?.role === "admin";
}

export async function getCustomerPortalAdminStoresByUserAction(userId: number) {
  try {
    await requireAdminSession();
    if (!Number.isSafeInteger(userId) || userId <= 0) {
      throw new Error("ไม่พบข้อมูลพนักงานที่ต้องการดู");
    }

    const supabase = getServerDatabase();
    const { data: user, error: userError } = await supabase
      .from("user_profiles")
      .select("username")
      .eq("id", userId)
      .maybeSingle();
    if (userError) throw userError;

    const username = String(user?.username || "").trim();
    if (!username) return { success: true as const, stores: [] };

    const { data, error } = await supabase
      .from("pg_stores")
      .select("store_code, store_name")
      .eq("mer_code", username)
      .eq("is_active", true)
      .order("store_name", { ascending: true });
    if (error) throw error;

    return { success: true as const, stores: data || [] };
  } catch (error: any) {
    console.error("Fetch customer portal admin stores error:", error);
    return {
      success: false as const,
      stores: [],
      message: error.message || "โหลดร้านค้าที่ผูกกับพนักงานไม่สำเร็จ",
    };
  }
}

// 🇹🇭 Helper Function: แปลง Timestamp เป็นเวลาไทย (Asia/Bangkok UTC+7)
export async function formatThaiDateTime(dateStr: string | null | undefined) {
  if (!dateStr) return "-";
  try {
    return new Date(dateStr).toLocaleString("th-TH", {
      timeZone: "Asia/Bangkok",
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    });
  } catch (e) {
    return dateStr;
  }
}

// 🇹🇭 Helper Function: แปลง timestamp เป็น YYYY-MM-DD โซนเวลาไทย (Asia/Bangkok)
function getIctDateStr(dateStr: string | null | undefined): string {
  if (!dateStr) return "";
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return "";
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Bangkok",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(d);
    const month = parts.find((p) => p.type === "month")?.value || "01";
    const day = parts.find((p) => p.type === "day")?.value || "01";
    const year = parts.find((p) => p.type === "year")?.value || "1970";
    return `${year}-${month}-${day}`;
  } catch {
    return "";
  }
}

// 🔍 Helper เช็คว่าสาขาเป็น BigC หรือไม่ (ตัดช่องว่าง + ตัวพิมพ์เล็ก)
function checkIsBigC(code: string = "", name: string = "") {
  const cleanCode = (code || "").toLowerCase().replace(/\s+/g, "");
  const cleanName = (name || "").toLowerCase().replace(/\s+/g, "");
  return (
    cleanCode.includes("pgbc") ||
    cleanCode.includes("bigc") ||
    cleanName.includes("bigc")
  );
}

function getStoreTargetPacks(target: any): number {
  if (
    Array.isArray(target?.product_targets) &&
    target.product_targets.length > 0
  ) {
    return target.product_targets.reduce(
      (sum: number, row: any) => sum + Number(row?.target || 0),
      0,
    );
  }

  const productTargets = Array.from(
    { length: 10 },
    (_, index) => target?.[`target${index + 1}`],
  );
  const hasProductTargets = productTargets.some(
    (value) => value !== null && value !== undefined && value !== "",
  );

  if (hasProductTargets) {
    return productTargets.reduce((sum, value) => sum + Number(value || 0), 0);
  }

  const legacyTargets = [
    target?.target_green90,
    target?.target_blue90,
    target?.target_orange100,
  ];
  const hasLegacyTargets = legacyTargets.some(
    (value) => value !== null && value !== undefined && value !== "",
  );

  if (hasLegacyTargets) {
    return legacyTargets.reduce((sum, value) => sum + Number(value || 0), 0);
  }

  return Number(target?.target_packs ?? target?.target ?? 0);
}

function getReportProductSalesBreakdown(report: any) {
  const directGreen = Number(report?.sales_qty_green90 ?? 0);
  const directBlue = Number(report?.sales_qty_blue90 ?? 0);
  const directOrange = Number(report?.sales_qty_orange100 ?? 0);

  const productRows = Array.isArray(report?.pg_daily_report_products)
    ? report.pg_daily_report_products
    : Array.isArray(report?.products)
      ? report.products
      : [];

  let nestedGreen = 0;
  let nestedBlue = 0;
  let nestedOrange = 0;

  for (const item of productRows) {
    if (String(item?.item_scope || "OUR").toUpperCase() === "COMPETITOR") {
      continue;
    }
    const barcode = String(item?.barcode ?? "").trim();
    const qty = Number(item?.sales_qty ?? 0);
    if (!barcode || Number.isNaN(qty)) continue;

    if (barcode === "8858678423339") nestedGreen += qty;
    else if (barcode === "8858678423681") nestedBlue += qty;
    else if (barcode === "8858678422875") nestedOrange += qty;
  }

  const hasNestedData = productRows.some(
    (item: any) => Number(item?.sales_qty ?? 0) > 0,
  );

  return {
    greenSets: hasNestedData ? nestedGreen : directGreen,
    blueSets: hasNestedData ? nestedBlue : directBlue,
    orangeSets: hasNestedData ? nestedOrange : directOrange,
  };
}

function getReportTotalSalesQty(report: any): number {
  const productRows = Array.isArray(report?.pg_daily_report_products)
    ? report.pg_daily_report_products
    : Array.isArray(report?.products)
      ? report.products
      : [];

  if (Array.isArray(productRows) && productRows.length > 0) {
    const ourProductRows = productRows.filter(
      (item: any) =>
        String(item?.item_scope || "OUR").toUpperCase() !== "COMPETITOR",
    );
    const totalProductQty = ourProductRows.reduce((sum: number, item: any) => {
      const qty = Number(item?.sales_qty ?? 0);
      return sum + (Number.isNaN(qty) ? 0 : qty);
    }, 0);

    if (ourProductRows.length > 0) return totalProductQty;
    if (productRows.some((item: any) => item?.item_scope === "COMPETITOR")) {
      return 0;
    }
  }

  return (
    Number(report?.sales_qty_green90 ?? 0) +
    Number(report?.sales_qty_blue90 ?? 0) +
    Number(report?.sales_qty_orange100 ?? 0)
  );
}

// 🖼️ Helper Parse & Normalize รูปภาพจาก activity_photos
function parsePhotoArray(fieldData: any) {
  if (!fieldData) return [];
  let list: any[] = [];

  if (Array.isArray(fieldData)) {
    list = fieldData;
  } else if (typeof fieldData === "string") {
    try {
      const parsed = JSON.parse(fieldData);
      list = Array.isArray(parsed) ? parsed : [parsed];
    } catch {
      if (fieldData.startsWith("http") || fieldData.startsWith("/")) {
        list = [fieldData];
      }
    }
  } else if (typeof fieldData === "object" && fieldData !== null) {
    list = [fieldData];
  }

  return list
    .map((item) => {
      if (typeof item === "string") {
        return { url: item, type: "", label: "" };
      }
      if (typeof item === "object" && item !== null) {
        return {
          url:
            item.url ||
            item.src ||
            item.image ||
            item.image_url ||
            item.photo_url ||
            "",
          type: item.type || "",
          label: item.label || "",
        };
      }
      return { url: "", type: "", label: "" };
    })
    .filter(
      (item) =>
        item.url && typeof item.url === "string" && item.url.trim() !== "",
    );
}

// 1. 📅 ดึงข้อมูล Time Attendance สำหรับส่งฝ่ายบัญชีทำค่าใช้จ่าย
export async function getAttendanceReportForAccounting() {
  const supabase = await getAdminClientInstance();
  try {
    const { data, error } = await supabase
      .from("pg_attendance_logs")
      .select(
        `
        id,
        user_id,
        store_code,
        store_name,
        check_in_at,
        check_out_at,
        check_in_latitude,
        check_in_longitude
      `,
      )
      .order("check_in_at", { ascending: false });

    if (error) throw error;
    return { success: true, data };
  } catch (error: any) {
    console.error("Accounting report error:", error);
    return { success: false, data: [], message: error.message };
  }
}

// 2. 📊 ดึงยอดขายสะสมเปรียบเทียบกับเป้าหมาย (Target) แยกตามสาขา
export async function getCustomerSalesVsTargetReport() {
  const supabase = await getAdminClientInstance();
  try {
    const { data: targets = [] } = await supabase
      .from("store_targets")
      .select("*");

    const { data: reports = [] } = await supabase.from(
      "pg_daily_activity_reports",
    ).select(`
        store_code,
        sales_qty_green90,
        sales_qty_blue90,
        sales_qty_orange100
      `);

    const performanceSummary = (targets || []).map((target: any) => {
      const storeReports = (reports || []).filter(
        (r: any) => r.store_code === target.store_code,
      );

      const actualGreen = storeReports.reduce(
        (sum: number, r: any) => sum + Number(r.sales_qty_green90 || 0),
        0,
      );
      const actualBlue = storeReports.reduce(
        (sum: number, r: any) => sum + Number(r.sales_qty_blue90 || 0),
        0,
      );
      const actualOrange = storeReports.reduce(
        (sum: number, r: any) => sum + Number(r.sales_qty_orange100 || 0),
        0,
      );

      const isBigC = checkIsBigC(target.store_code, target.store_name);

      const totalActualPacks = isBigC
        ? (actualGreen + actualBlue) * 2
        : actualGreen + actualBlue + actualOrange * 2;

      return {
        storeCode: target.store_code,
        storeName: target.store_name,
        targetPacks: getStoreTargetPacks(target),
        actualPacks: totalActualPacks,
        greenSales: actualGreen,
        blueSales: actualBlue,
        orangeSales: actualOrange,
        achievedPercent:
          getStoreTargetPacks(target) > 0
            ? Math.round((totalActualPacks / getStoreTargetPacks(target)) * 100)
            : 0,
      };
    });

    return { success: true, data: performanceSummary };
  } catch (error: any) {
    console.error("Sales vs Target report error:", error);
    return { success: false, data: [], message: error.message };
  }
}

// 3. ดึงรายชื่อสาขาและเป้าหมายทั้งหมด
export async function getStoreTargets() {
  const supabase = await getAdminClientInstance();
  try {
    const { data, error } = await supabase
      .from("performance_targets")
      .select("*")
      .order("scope_type", { ascending: true })
      .order("scope_label", { ascending: true });

    if (error) throw error;
    return { success: true, data };
  } catch (error: any) {
    console.error("Get store targets error:", error);
    return { success: false, data: [], message: error.message };
  }
}

// 4. บันทึกหรืออัปเดตข้อมูลเป้าหมายสาขาแบบแยกราย SKU
export async function saveStoreTargetAction(payload: {
  id?: number | string;
  scope_type?: string;
  scope_value?: string;
  scope_label?: string;
  store_code: string;
  store_name: string;
  target_green90?: number;
  target_blue90?: number;
  target_orange100?: number;
  price_green90?: number;
  price_blue90?: number;
  price_orange100?: number;
  promotion_id?: string | number | null;
  promotion_name?: string | null;
  promotion_title?: string | null;
  calculation_period?: "DAILY" | "MONTHLY" | null;
  target_type?: string | null;
  target_value?: string | null;
  target_round?: string | null;
  product1_id?: string | number | null;
  product2_id?: string | number | null;
  product3_id?: string | number | null;
  target1?: number;
  target2?: number;
  target3?: number;
  price1?: number;
  price2?: number;
  price3?: number;
  products?: Array<{
    product_id: string | number | null;
    target: number;
    price: number;
  }>;
}) {
  const actor = await requireAdminSession();
  const supabase = getServerDatabase();
  try {
    const scopeType = normalizeTargetScopeType(
      payload.scope_type || "STORE_CODE",
    );
    if (!scopeType) throw new Error("ไม่รองรับขอบเขต Target ที่เลือก");
    let targetEmployeeGroup = "";
    let canonicalScopeLabel = "";
    let scopeValue = String(
      payload.scope_value ||
        (scopeType === "STORE_CODE" ? payload.store_code : ""),
    ).trim();
    let scopeLabel = String(
      payload.scope_label ||
        (scopeType === "STORE_CODE" ? payload.store_name : ""),
    ).trim();
    if (!scopeValue) throw new Error("กรุณาระบุขอบเขตของ Target");

    if (scopeType === "EMPLOYEE") {
      const { data: employee, error } = await supabase
        .from("user_profiles")
        .select("id, employee_id, display_name, username, company_tag, is_active")
        .eq("id", scopeValue)
        .maybeSingle();
      if (error) throw error;
      const group = String(employee?.company_tag || "").toUpperCase();
      if (
        !employee?.is_active ||
        (!group.startsWith("PG") && !group.startsWith("BA"))
      ) {
        throw new Error("ไม่พบพนักงาน PG/BA ที่เปิดใช้งาน");
      }
      scopeValue = String(employee.id);
      targetEmployeeGroup = group;
      scopeLabel =
        scopeLabel ||
        `${employee.display_name || employee.username || scopeValue}${
          employee.employee_id ? ` (${employee.employee_id})` : ""
        }`;
    } else if (scopeType === "STORE_CODE") {
      const { data: store, error } = await supabase
        .from("pg_stores")
        .select("id, store_code, store_name")
        .eq("store_code", scopeValue)
        .eq("is_active", true)
        .order("id", { ascending: true })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      if (!store) throw new Error("ไม่พบสาขาที่เปิดใช้งาน");
      scopeValue = String(store.store_code).trim();
      scopeLabel = store.store_name || scopeLabel || scopeValue;
      canonicalScopeLabel = String(store.store_name || scopeLabel);
    } else {
      const { data: store, error } = await supabase
        .from("pg_stores")
        .select("account")
        .eq("account", scopeValue)
        .eq("is_active", true)
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      if (!store?.account) throw new Error("ไม่พบ Account ที่เปิดใช้งาน");
      scopeValue = String(store.account).trim().toLowerCase();
      scopeLabel = String(store.account).trim();
      canonicalScopeLabel = scopeLabel;
    }

    let promotionName =
      payload.promotion_name ?? payload.promotion_title ?? null;
    let calculationPeriod = payload.calculation_period || "DAILY";
    const promotionId =
      payload.promotion_id == null ? "" : String(payload.promotion_id);
    if (promotionId) {
      const { data: promotion, error } = await supabase
        .from("promotions")
        .select(
          "id, campaign_title, target_type, target_value, staff_group, calculation_period",
        )
        .eq("id", promotionId)
        .maybeSingle();
      if (error) throw error;
      if (!promotion) throw new Error("ไม่พบโปรโมชั่นที่เลือก");
      promotionName = promotion.campaign_title || promotionName;
      calculationPeriod = promotion.calculation_period || calculationPeriod;
      if (
        scopeType === "EMPLOYEE" &&
        !matchesPromotionStaffGroup(promotion, targetEmployeeGroup)
      ) {
        throw new Error("กลุ่มพนักงานไม่ตรงกับโปรโมชั่นที่เลือก");
      }
      if (
        scopeType === "EMPLOYEE" &&
        ["EMPLOYEE", "USER_ID"].includes(
          String(promotion.target_type || "").toUpperCase(),
        ) &&
        !matchesPromotionTarget(promotion, { user_id: scopeValue })
      ) {
        throw new Error("โปรโมชั่นนี้กำหนดให้พนักงานคนอื่น");
      }
      if (
        scopeType === "ACCOUNT" &&
        ["ACCOUNT", "COMPANY_TAG"].includes(
          String(promotion.target_type || "").toUpperCase(),
        ) &&
        !matchesPromotionTarget(promotion, { account: scopeValue })
      ) {
        throw new Error("โปรโมชั่นนี้กำหนดให้ Account อื่น");
      }
      if (
        scopeType === "STORE_CODE" &&
        String(promotion.target_type || "").toUpperCase() === "STORE_CODE" &&
        !matchesPromotionTarget(promotion, { store_code: scopeValue })
      ) {
        throw new Error("โปรโมชั่นนี้กำหนดให้สาขาอื่น");
      }
    }

    const productRows = payload.products ?? [
      {
        product_id: payload.product1_id ?? null,
        target: payload.target1 ?? payload.target_green90 ?? 0,
        price: payload.price1 ?? payload.price_green90 ?? 150,
      },
      {
        product_id: payload.product2_id ?? null,
        target: payload.target2 ?? payload.target_blue90 ?? 0,
        price: payload.price2 ?? payload.price_blue90 ?? 142,
      },
      {
        product_id: payload.product3_id ?? null,
        target: payload.target3 ?? payload.target_orange100 ?? 0,
        price: payload.price3 ?? payload.price_orange100 ?? 100,
      },
    ];

    const totalPacks = productRows.reduce(
      (sum, row) => sum + Number(row.target || 0),
      0,
    );

    const totalRevenue = productRows.reduce(
      (sum, row) => sum + Number(row.target || 0) * Number(row.price || 0),
      0,
    );

    const targetData = {
      scope_type: scopeType,
      scope_value: scopeValue,
      scope_label: canonicalScopeLabel || scopeLabel,
      promotion_id: promotionId,
      promotion_name: promotionName,
      calculation_period: calculationPeriod,
      target_packs: totalPacks,
      target_revenue: totalRevenue,
      product_targets: productRows,
      updated_at: new Date().toISOString(),
    };

    const targetId = payload.id == null ? null : Number(payload.id);
    if (
      targetId !== null &&
      (!Number.isSafeInteger(targetId) || targetId <= 0)
    ) {
      throw new Error("รหัส Target ไม่ถูกต้อง");
    }
    const { data, error } = await supabase.rpc(
      "save_performance_target_with_revision",
      {
        p_target_id: targetId,
        p_target: targetData,
        p_actor_user_id: actor.id,
        p_actor_name: actor.username,
      },
    );
    if (error) throw error;
    if (!data) throw new Error("บันทึกเป้าหมายไม่สำเร็จ");
    return { success: true, data };
  } catch (error: any) {
    console.error("Save store target error:", error);
    return {
      success: false,
      message: error.message || "ไม่สามารถบันทึกเป้าหมายได้",
    };
  }
}

export async function getTargetEmployeesAction() {
  const supabase = await getAdminClientInstance();
  try {
    const { data, error } = await supabase
      .from("user_profiles")
      .select("id, employee_id, display_name, username, company_tag, is_active")
      .eq("is_active", true)
      .order("display_name", { ascending: true });
    if (error) throw error;
    const employees = (data || []).filter((employee: any) => {
      const group = String(employee.company_tag || "").toUpperCase();
      return group.startsWith("PG") || group.startsWith("BA");
    });
    return { success: true, data: employees };
  } catch (error: any) {
    console.error("Get target employees error:", error);
    return { success: false, data: [], message: error.message };
  }
}

// 5. ดึงรายชื่อร้านค้าทั้งหมด
export async function getAvailableStores() {
  const supabase = await getAdminClientInstance();
  try {
    const { data, error } = await supabase
      .from("pg_stores")
      .select(
        "id, store_code, store_name, area, company_tag, account, is_active",
      )
      .eq("is_active", true)
      .order("id", { ascending: true });

    if (error) throw error;
    const uniqueStores = deduplicateStoresByCode(data || []).sort((a, b) =>
      String(a.store_name || "").localeCompare(String(b.store_name || ""), "th"),
    );
    return { success: true, data: uniqueStores };
  } catch (error: any) {
    console.error("Fetch available stores error:", error);
    return { success: false, data: [], message: error.message };
  }
}

// 6. 🏆 ดึงโปรไฟล์พนักงาน + สถานที่ Check-in + ยอดขายจริงวันนี้ + ยอดสะสมประจำเดือน
export async function getUserDashboardDataAction(userIdInput: number | string) {
  await requireDashboardUserAccess(Number(userIdInput));
  const supabase = await getClientInstance();
  const userId = Number(userIdInput);

  try {
    const now = new Date();
    const yearMonthDay = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Bangkok",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(now);

    const firstDayOfMonth = `${yearMonthDay.substring(0, 7)}-01`;

    const [
      profileById,
      profileByUserId,
      profileLegacy,
      { data: attendance },
      { data: recentReports },
      { data: monthlyReports },
      { data: giftReports },
    ] = await Promise.all([
      supabase
        .from("user_profiles")
        .select("display_name, employee_id, area, company_tag")
        .eq("id", userId)
        .maybeSingle(),
      supabase
        .from("user_profiles")
        .select("display_name, employee_id, area, company_tag")
        .eq("user_id", userId)
        .maybeSingle(),
      supabase
        .from("profiles")
        .select("display_name, employee_id, area, company_tag")
        .eq("id", userId)
        .maybeSingle(),
      supabase
        .from("pg_attendance_logs")
        .select("store_code, store_name")
        .eq("user_id", userId)
        .order("check_in_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase
        .from("pg_daily_activity_reports")
        .select("*, pg_daily_report_products (*)")
        .eq("user_id", userId)
        .eq("report_date", yearMonthDay)
        .order("id", { ascending: false }),
      supabase
        .from("pg_daily_activity_reports")
        .select("*, pg_daily_report_products (*)")
        .eq("user_id", userId)
        .gte("report_date", firstDayOfMonth)
        .lte("report_date", yearMonthDay),
      supabase
        .from("pg_daily_activity_reports")
        .select("store_code, promotion_id, promotion_gift_given")
        .eq("user_id", userId)
        .not("promotion_id", "is", null),
    ]);

    const profile: any =
      profileById.data || profileByUserId.data || profileLegacy.data || null;

    const activeStoreCode = attendance?.store_code || profile?.area || "";

    const todayReport = recentReports?.[0] || null;

    const giftPromotionIds = Array.from(
      new Set(
        (giftReports || []).map((report: any) => String(report.promotion_id)),
      ),
    );

    const [
      employeeTargetsResult,
      storeTargetsResult,
      activeStoreResult,
      promotionResult,
      giftPromotionsResult,
    ] =
      await Promise.all([
        supabase
          .from("performance_targets")
          .select("*")
          .eq("scope_type", "EMPLOYEE")
          .eq("scope_value", String(userId)),
        activeStoreCode
          ? supabase
              .from("performance_targets")
              .select("*")
              .eq("scope_type", "STORE_CODE")
              .eq("scope_value", activeStoreCode)
          : Promise.resolve({ data: [], error: null }),
        activeStoreCode
          ? supabase
              .from("pg_stores")
              .select("store_code, account, company_tag")
              .eq("store_code", activeStoreCode)
              .maybeSingle()
          : Promise.resolve({ data: null, error: null }),
        todayReport?.promotion_id
          ? supabase
              .from("promotions")
              .select(
                "id, campaign_title, items:promotion_items(*, products(barcode, descriptions, sku_code))",
              )
              .eq("id", String(todayReport.promotion_id))
              .maybeSingle()
          : Promise.resolve({ data: null }),
        giftPromotionIds.length
          ? supabase
              .from("promotions")
              .select("id, campaign_title, track_gift_inventory, gift_items")
              .in("id", giftPromotionIds)
          : Promise.resolve({ data: [] }),
      ]);
    for (const result of [
      employeeTargetsResult,
      storeTargetsResult,
      activeStoreResult,
    ]) {
      if (result.error) throw result.error;
    }
    const activeStore = activeStoreResult.data;
    const accountValue = String(activeStore?.account || "")
      .trim()
      .toLowerCase();
    const accountTargetsResult = accountValue
      ? await supabase
          .from("performance_targets")
          .select("*")
          .eq("scope_type", "ACCOUNT")
          .eq("scope_value", accountValue)
      : { data: [], error: null };
    if (accountTargetsResult.error) throw accountTargetsResult.error;
    const currentTarget = findApplicableTarget(
      [
        ...(employeeTargetsResult.data || []),
        ...(storeTargetsResult.data || []),
        ...(accountTargetsResult.data || []),
      ],
      {
        user_id: userId,
        store_code: activeStoreCode,
        account: activeStore?.account,
        company_tag: activeStore?.company_tag,
      },
      todayReport?.promotion_id,
    );
    const storeTarget = currentTarget;
    const currentPromotion = promotionResult.data;
    const trackedGiftPromotions = (giftPromotionsResult.data || []).filter(
      (promotion: any) => promotion.track_gift_inventory,
    );
    const giftPromotionById = new Map(
      trackedGiftPromotions.map((promotion: any) => [
        String(promotion.id),
        promotion,
      ]),
    );
    const giftStoreCodes = Array.from(
      new Set(
        (giftReports || [])
          .filter((report: any) =>
            giftPromotionById.has(String(report.promotion_id)),
          )
          .map((report: any) => String(report.store_code || ""))
          .filter(Boolean),
      ),
    );
    const { data: giftStores } = giftStoreCodes.length
      ? await supabase
          .from("pg_stores")
          .select("store_code, store_name")
          .in("store_code", giftStoreCodes)
      : { data: [] };
    const giftStoreNames = new Map(
      (giftStores || []).map((store: any) => [
        String(store.store_code),
        String(store.store_name || store.store_code),
      ]),
    );
    const giftInventoryRows = new Map<string, any>();

    for (const promotion of trackedGiftPromotions as any[]) {
      const promotionReports = (giftReports || []).filter(
        (report: any) => String(report.promotion_id) === String(promotion.id),
      );
      const storeCodes = new Set(
        promotionReports
          .map((report: any) => String(report.store_code || ""))
          .filter(Boolean),
      );
      for (const gift of promotion.gift_items || []) {
        const giftKey = String(gift.key || "");
        if (!giftKey) continue;
        for (const storeCode of storeCodes) {
          const key = `${promotion.id}:${giftKey}:${storeCode}`;
          giftInventoryRows.set(key, {
            key,
            promotionId: String(promotion.id),
            storeCode,
            campaignTitle: promotion.campaign_title || "แคมเปญ",
            giftName: gift.name || giftKey,
            given: 0,
          });
        }
      }
    }

    for (const report of giftReports || []) {
      const quantities = report.promotion_gift_given || {};
      for (const [giftKey, quantity] of Object.entries(quantities)) {
        const key = `${report.promotion_id}:${giftKey}:${report.store_code}`;
        const row = giftInventoryRows.get(key);
        if (row) row.given += Number(quantity || 0);
      }
    }

    const giftPerformanceGroups = new Map<string, any>();
    for (const inventoryRow of giftInventoryRows.values()) {
      const groupKey = `${inventoryRow.promotionId}:${inventoryRow.storeCode}`;
      let group = giftPerformanceGroups.get(groupKey);
      if (!group) {
        group = {
          key: groupKey,
          storeCode: inventoryRow.storeCode,
          storeName:
            giftStoreNames.get(inventoryRow.storeCode) ||
            inventoryRow.storeCode,
          campaignTitle: inventoryRow.campaignTitle,
          totalGiven: 0,
          gifts: [],
        };
        giftPerformanceGroups.set(groupKey, group);
      }
      group.totalGiven += inventoryRow.given;
      group.gifts.push({
        key: inventoryRow.key,
        name: inventoryRow.giftName,
        given: inventoryRow.given,
      });
    }
    const giftPerformance = Array.from(giftPerformanceGroups.values()).sort(
      (a: any, b: any) =>
        `${a.storeName}:${a.campaignTitle}`.localeCompare(
          `${b.storeName}:${b.campaignTitle}`,
          "th",
        ),
    );

    let monthlyTotalPacks = 0;
    if (monthlyReports && monthlyReports.length > 0) {
      monthlyReports.forEach((r: any) => {
        monthlyTotalPacks += getReportTotalSalesQty(r);
      });
    }
    let monthlyCommission: {
      targetQty: number;
      creditedSales: number;
      commissionAmount: number;
      planCount: number;
    } | null = null;
    const reportPromotionIds = Array.from(
      new Set(
        (monthlyReports || [])
          .map((report: any) => String(report.promotion_id || ""))
          .filter(Boolean),
      ),
    );
    const reportPromotionsResult = reportPromotionIds.length
      ? await supabase
          .from("promotions")
          .select(
            "id, commission_plan_id, items:promotion_items(item_scope, credit_factor, products(barcode))",
          )
          .in("id", reportPromotionIds)
      : { data: [], error: null };
    if (reportPromotionsResult.error) throw reportPromotionsResult.error;
    const reportPromotionsById = new Map(
      (reportPromotionsResult.data || []).map((promotion: any) => [
        String(promotion.id),
        promotion,
      ]),
    );
    const commissionPlanIds = Array.from(
      new Set(
        (monthlyReports || [])
          .map((report: any) => {
            const promotion = report.promotion_id
              ? reportPromotionsById.get(String(report.promotion_id))
              : null;
            return String(
              resolveCommissionPlanSettings(report, promotion, null).planId ||
                "",
            );
          })
          .filter(Boolean),
      ),
    );
    if (commissionPlanIds.length) {
      const { data: commissionPlans, error: commissionPlansError } =
        await supabase
          .from("commission_plans")
          .select("id, name, target_qty, commission_rules")
          .in("id", commissionPlanIds);
      if (commissionPlansError) throw commissionPlansError;
      const commissionPlansById = new Map(
        (commissionPlans || []).map((plan: any) => [
          String(plan.id),
          plan,
        ]),
      );
      const planReports = (monthlyReports || []).flatMap((report: any) => {
        const promotion = report.promotion_id
          ? reportPromotionsById.get(String(report.promotion_id))
          : null;
        const planId = String(
          resolveCommissionPlanSettings(report, promotion, null).planId || "",
        );
        if (!planId) return [];
        const plan = commissionPlansById.get(planId);
        const currentSettings = resolveCommissionPlanSettings(
          report,
          promotion,
          plan,
        );
        const targetQty = currentSettings.targetQty;
        const rules = currentSettings.rules;
        if (!rules || !Number.isFinite(targetQty) || targetQty <= 0) {
          throw new Error(
            `แผนคอมมิชชั่น ${planId} ไม่มี Target หรือกติกาที่สมบูรณ์`,
          );
        }
        const reportProducts = Array.isArray(
          report.pg_daily_report_products,
        )
          ? report.pg_daily_report_products
          : [];
        const creditedSales = reportProducts.reduce(
          (sum: number, product: any) => {
            if (
              String(product.item_scope || "OUR").toUpperCase() ===
              "COMPETITOR"
            ) {
              return sum;
            }
            return (
              sum +
              Number(product.sales_qty || 0) *
                getCurrentPromotionCreditFactor(product, promotion)
            );
          },
          0,
        );
        const reportDate = String(report.report_date || "").split("T")[0];
        return [
          {
            userId,
            planId,
            planName: currentSettings.name,
            monthKey: reportDate.slice(0, 7),
            creditedSales,
            targetQty,
            rules,
            reportDate,
            storeCode: String(report.store_code || "").trim(),
          },
        ];
      });
      const pooledPlanPerformance =
        aggregateCommissionPlanReports(planReports);
      if (pooledPlanPerformance.length) {
        monthlyCommission = pooledPlanPerformance.reduce(
          (summary, performance) => ({
            targetQty: summary.targetQty + performance.targetQty,
            creditedSales: summary.creditedSales + performance.creditedSales,
            commissionAmount:
              summary.commissionAmount +
              calculatePromotionCommission(
                performance.creditedSales,
                performance.targetQty,
                performance.rules,
              ).incentiveAmount,
            planCount: summary.planCount + 1,
          }),
          { targetQty: 0, creditedSales: 0, commissionAmount: 0, planCount: 0 },
        );
      }
    }

    return {
      success: true,
      profile: profile || {
        display_name: `PG-${userId}`,
        employee_id: `PG-${userId}`,
        area: "",
        company_tag: "",
      },
      storeName: attendance?.store_name || "ยังไม่ได้บันทึก Check-in วันนี้",
      storeCode: activeStoreCode,
      storeTarget: storeTarget
        ? { ...storeTarget, target_packs: getStoreTargetPacks(storeTarget) }
        : null,
      todaySales: todayReport || null,
      currentPromotion,
      todaySalesTotalPacks: getReportTotalSalesQty(todayReport),
      monthlyProgress: {
        total_packs: monthlyTotalPacks,
      },
      monthlyCommission,
      giftPerformance,
    };
  } catch (error: any) {
    console.error("GetUserDashboardDataAction Error:", error);
    return { success: false, message: error.message };
  }
}

export async function getUserDashboardHistoryAction(
  userIdInput: number | string,
) {
  const userId = Number(userIdInput);
  await requireDashboardUserAccess(userId);
  const supabase = await getClientInstance();

  try {
    const reports: any[] = [];
    const pageSize = 1000;
    for (let offset = 0; ; offset += pageSize) {
      const { data, error } = await supabase
        .from("pg_daily_activity_reports")
        .select(
          "id, report_date, store_code, promotion_id, promotion_gift_given, pg_daily_report_products(barcode, descriptions, item_scope, sales_qty, price_our, credit_factor, promotion_target_qty)",
        )
        .eq("user_id", userId)
        .order("id", { ascending: false })
        .range(offset, offset + pageSize - 1);
      if (error) throw error;
      reports.push(...(data || []));
      if (!data || data.length < pageSize) break;
    }

    const promotionIds = Array.from(
      new Set(
        reports
          .map((report) => String(report.promotion_id || ""))
          .filter(Boolean),
      ),
    );
    const storeCodes = Array.from(
      new Set(
        reports
          .map((report) => String(report.store_code || ""))
          .filter(Boolean),
      ),
    );
    const promotions: any[] = [];
    const stores: any[] = [];
    const storeTargets: any[] = [];
    for (let offset = 0; offset < promotionIds.length; offset += 100) {
      const { data, error } = await supabase
        .from("promotions")
        .select(
          "id, campaign_title, start_date, end_date, calculation_period, track_gift_inventory, gift_items",
        )
        .in("id", promotionIds.slice(offset, offset + 100));
      if (error) throw error;
      promotions.push(...(data || []));
    }
    for (let offset = 0; offset < storeCodes.length; offset += 100) {
      const { data, error } = await supabase
        .from("pg_stores")
        .select("store_code, store_name, account, company_tag")
        .in("store_code", storeCodes.slice(offset, offset + 100));
      if (error) throw error;
      stores.push(...(data || []));
    }
    const accountValues = Array.from(
      new Set(
        stores
          .flatMap((store: any) => [store.account, store.company_tag])
          .map((value) => String(value || "").trim().toLowerCase())
          .filter(Boolean),
      ),
    );
    const targetQueries = [
      supabase
        .from("performance_targets")
        .select("*")
        .eq("scope_type", "EMPLOYEE")
        .eq("scope_value", String(userId)),
      ...(storeCodes.length
        ? [
            supabase
              .from("performance_targets")
              .select("*")
              .eq("scope_type", "STORE_CODE")
              .in("scope_value", storeCodes),
          ]
        : []),
      ...(accountValues.length
        ? [
            supabase
              .from("performance_targets")
              .select("*")
              .eq("scope_type", "ACCOUNT")
              .in("scope_value", accountValues),
          ]
        : []),
    ];
    const targetResults = await Promise.all(targetQueries);
    for (const result of targetResults) {
      if (result.error) throw result.error;
      storeTargets.push(
        ...(result.data || []).map((item: any) => ({
          ...item,
          target_packs: getStoreTargetPacks(item),
        })),
      );
    }
    return {
      success: true as const,
      reports,
      promotions,
      stores,
      storeTargets,
    };
  } catch (error: any) {
    console.error("GetUserDashboardHistoryAction Error:", error);
    return {
      success: false as const,
      message: error.message || "ไม่สามารถโหลดประวัติผลงานได้",
    };
  }
}

// 7. ลบเป้าหมายสาขาออกจากระบบ
export async function deleteStoreTargetAction(targetId: number | string) {
  const supabase = await getAdminClientInstance();
  try {
    const { error } = await supabase
      .from("performance_targets")
      .delete()
      .eq("id", targetId);

    if (error) throw error;
    return { success: true };
  } catch (error: any) {
    console.error("Delete store target error:", error);
    return {
      success: false,
      message: error.message || "ไม่สามารถลบเป้าหมายได้",
    };
  }
}

// 8. คำนวณ Commission ประจำรอบตามจำนวนวันทำงานจริง

function prorateCommissionRules(rules: any, dayShare: number) {
  if (!rules) return rules;
  const prorate = (value: unknown) =>
    value === null || value === undefined || value === ""
      ? value
      : Number(value) * dayShare;

  return {
    ...rules,
    tiers: Array.isArray(rules.tiers)
      ? rules.tiers.map((tier: any) => ({
          ...tier,
          min_credited_qty: prorate(tier.min_credited_qty),
          payout: prorate(tier.payout),
        }))
      : [],
    step: rules.step
      ? {
          ...rules.step,
          start_qty: prorate(rules.step.start_qty),
          step_qty: prorate(rules.step.step_qty),
          payout: prorate(rules.step.payout),
        }
      : rules.step,
  };
}

export async function calculateBigCCommission(
  totalPacksForDay: number = 0,
  _unusedBlueSets: number = 0,
  _unusedOrangeSets: number = 0,
  workingDays: number = 1,
  _storeCodeOrName: string = "",
): Promise<CommissionResult> {
  const totalPacksSold = Math.max(0, Number(totalPacksForDay) || 0);
  const wDays = workingDays > 0 ? workingDays : 1;
  const baseSalary = wDays * 700;
  let incentiveAmount = 0;
  let tierStatus = "";
  let nextTierDifference = 0;

  if (totalPacksSold < 30) {
    incentiveAmount = 0;
    tierStatus = "ยังไม่ถึงเกณฑ์ 80%";
    nextTierDifference = 30 - totalPacksSold;
  } else if (totalPacksSold < 40) {
    incentiveAmount = 100;
    tierStatus = "ผ่านเกณฑ์ 80% (รับคอมมิชชั่น 100฿)";
    nextTierDifference = 40 - totalPacksSold;
  } else {
    const extraSteps = Math.floor((totalPacksSold - 40) / 10);
    incentiveAmount = 200 + extraSteps * 100;

    if (extraSteps > 0) {
      tierStatus = `ถึงเป้า 100% + โบนัสเพิ่ม ${extraSteps} ขั้น (รับ ${incentiveAmount}฿)`;
    } else {
      tierStatus = "บรรลุเป้าหมาย 100% (รับคอมมิชชั่น 200฿)";
    }

    nextTierDifference = 10 - ((totalPacksSold - 40) % 10);
  }

  const achievementPercent =
    totalPacksSold >= 40
      ? Math.round((totalPacksSold / 40) * 100)
      : totalPacksSold >= 30
        ? 80
        : Math.round((totalPacksSold / 30) * 80);

  return {
    totalSetsSold: totalPacksSold,
    totalPacksSold,
    baseSalary,
    incentiveAmount,
    totalEarning: baseSalary + incentiveAmount,
    achievementPercent,
    tierStatus,
    nextTierDifference,
  };
}

// Helper คำนวณค่าแรงจาก Log เข้า-ออกงาน
function getWageFromAttendanceLog(log: any): number {
  if (!log.check_in_at || !log.check_out_at) return 0;

  const checkIn = new Date(log.check_in_at).getTime();
  const checkOut = new Date(log.check_out_at).getTime();
  const workedHours = Number(
    ((checkOut - checkIn) / (1000 * 60 * 60)).toFixed(1),
  );

  if (workedHours > 0 && workedHours < 6) {
    return 350;
  } else if (workedHours >= 6) {
    return 700;
  }

  return 0;
}

// 🇹🇭 Helper Function: คำนวณค่าแรงรายวันตามจำนวนชั่วโมงทำงานจริง
function calculateDailyWage(hours: number, baseRate: number = 700): number {
  if (hours >= 9) {
    return baseRate;
  } else if (hours >= 1) {
    return baseRate / 2;
  } else {
    return 0;
  }
}

// 10. 📅 ดึงรายงาน Time Attendance & Expense
export async function getAdminAttendanceExpenseReportAction(params?: {
  startDate?: string;
  endDate?: string;
  storeCode?: string;
  storeCodes?: string[];
}) {
  try {
    if (params?.storeCodes && params.storeCodes.length === 0) {
      return { success: true, data: [] };
    }
    const supabase = await getAdminClientInstance();
    const { data: userProfiles, error: userError } = await supabase
      .from("user_profiles")
      .select(
        "id, display_name, employee_id, username, base_salary, company_tag, employment_type, payroll_cycle",
      );

    if (userError) {
      throw new Error(
        `โหลดข้อมูลพนักงานสำหรับรอบจ่ายไม่สำเร็จ: ${userError.message}`,
      );
    }

    let query = supabase
      .from("pg_attendance_logs")
      .select("*")
      .order("check_in_at", { ascending: false });

    if (params?.startDate) {
      query = query.gte("check_in_at", `${params.startDate}T00:00:00+07:00`);
    }
    if (params?.endDate) {
      query = query.lte("check_in_at", `${params.endDate}T23:59:59+07:00`);
    }
    if (params?.storeCode && params.storeCode !== "ALL") {
      query = query.eq("store_code", params.storeCode);
    }
    if (params?.storeCodes) {
      query = query.in("store_code", params.storeCodes);
    }

    const { data: logs, error } = await query;
    if (error) throw error;

    const mappedLogs = (logs || []).map((log) => {
      const userObj = (userProfiles || []).find(
        (profile) => String(profile.id) === String(log.user_id),
      );

      const empDisplayName =
        userObj?.display_name || userObj?.username || `PG-${log.user_id}`;
      const empCode =
        userObj?.employee_id || userObj?.username || `PG-${log.user_id}`;

      let workedHours = 0;
      if (log.check_in_at && log.check_out_at) {
        const checkIn = new Date(log.check_in_at).getTime();
        const checkOut = new Date(log.check_out_at).getTime();
        const diffMs = checkOut - checkIn;
        workedHours = Number((diffMs / (1000 * 60 * 60)).toFixed(1));
      }

      const salaryValue = String(userObj?.base_salary ?? "")
        .replace(/[,฿]/g, "")
        .replace(/บาท/g, "")
        .replace(/\/วัน/g, "")
        .trim();
      const parsedSalary = Number(salaryValue);
      const configuredSalary =
        salaryValue && Number.isFinite(parsedSalary) ? parsedSalary : 700;
      // พนักงานรายเดือนใช้ฐานเงินเดือนเต็มโดยไม่เฉลี่ยเป็นรายวัน
      const employmentType = String(userObj?.employment_type || "")
        .trim()
        .toLowerCase();
      const isMonthly =
        employmentType === "รายเดือน" || employmentType === "monthly";
      const baseSalaryRate = configuredSalary;

      const dayValue = workedHours >= 9 ? 1 : workedHours >= 1 ? 0.5 : 0;
      const dailyWage = isMonthly
        ? 0
        : calculateDailyWage(workedHours, baseSalaryRate);

      return {
        id: log.id,
        userId: log.user_id,
        empId: empCode,
        employeeId: empCode,
        employeeCode: userObj?.employee_id || "",
        username: userObj?.username || "",
        companyTag: userObj?.company_tag || "",
        displayName: empDisplayName,
        storeCode: log.store_code,
        storeName: log.store_name,
        checkInAt: log.check_in_at,
        checkOutAt: log.check_out_at,
        checkInLat: log.check_in_latitude,
        checkInLon: log.check_in_longitude,
        workedHours,
        dayValue,
        isMonthly,
        payrollCycle:
          userObj?.payroll_cycle === "LEGACY_PG_3_DAY"
            ? "LEGACY_PG_3_DAY"
            : "STANDARD",
        baseSalaryRate,
        dailyWage,
        checkInPhoto: log.check_in_image_url || log.check_in_photo || "",
        checkOutPhoto: log.check_out_image_url || log.check_out_photo || "",
      };
    });

    // ค่าแรงคิดต่อคนต่อวัน: เข้าร้านแรก -> ออกร้านสุดท้าย (>=9 ชม. เต็มวัน, 1-8 ชม. ครึ่งวัน)
    const dayGroups = new Map<string, typeof mappedLogs>();
    for (const log of mappedLogs) {
      const key = `${log.userId}:${getIctDateStr(log.checkInAt)}`;
      const group = dayGroups.get(key);
      if (group) group.push(log);
      else dayGroups.set(key, [log]);
    }

    const wageByLogId = new Map<
      number,
      { dayWorkedHours: number; dayValue: number; dailyWage: number }
    >();
    for (const group of dayGroups.values()) {
      const sorted = [...group].sort(
        (a, b) =>
          new Date(a.checkInAt).getTime() - new Date(b.checkInAt).getTime(),
      );
      const firstIn = new Date(sorted[0].checkInAt).getTime();
      const lastOut = Math.max(
        0,
        ...sorted
          .filter((item) => item.checkOutAt)
          .map((item) => new Date(item.checkOutAt).getTime()),
      );
      const dayWorkedHours =
        lastOut > firstIn
          ? Number(((lastOut - firstIn) / (1000 * 60 * 60)).toFixed(1))
          : 0;
      const rate = sorted[0].baseSalaryRate;

      sorted.forEach((item, index) => {
        wageByLogId.set(item.id, {
          dayWorkedHours,
          dayValue:
            index === 0
              ? dayWorkedHours >= 9
                ? 1
                : dayWorkedHours >= 1
                  ? 0.5
                  : 0
              : 0,
          dailyWage: sorted[index].isMonthly
            ? 0
            : index === 0
              ? calculateDailyWage(dayWorkedHours, rate)
              : 0,
        });
      });
    }

    const monthlyWages = getMonthlyWageByLogId(mappedLogs);
    for (const [logId, dailyWage] of monthlyWages) {
      const wage = wageByLogId.get(logId);
      if (wage) wageByLogId.set(logId, { ...wage, dailyWage });
    }

    const formattedLogs = mappedLogs.map((log) => ({
      ...log,
      ...wageByLogId.get(log.id),
    }));

    return { success: true, data: formattedLogs };
  } catch (error: any) {
    console.error("Get admin attendance report error:", error);
    return { success: false, data: [], message: error.message };
  }
}

// 11. 💰 ดึงรายงานสรุปเงินเดือน (Admin Salary Summary Report)
function getPreviousCalendarMonthRange(referenceDateStr?: string): {
  startDate: string;
  endDate: string;
  daysInMonth: number;
} {
  const base =
    referenceDateStr && /^\d{4}-\d{2}-\d{2}$/.test(referenceDateStr)
      ? new Date(`${referenceDateStr}T00:00:00Z`)
      : new Date();

  const year = base.getUTCFullYear();
  const month = base.getUTCMonth();

  const prevStart = new Date(Date.UTC(year, month - 1, 1));
  const prevEnd = new Date(Date.UTC(year, month, 0));

  const formatDate = (d: Date) => d.toISOString().slice(0, 10);

  return {
    startDate: formatDate(prevStart),
    endDate: formatDate(prevEnd),
    daysInMonth: prevEnd.getUTCDate(),
  };
}

function getDaysInMonthFromDateStr(dateStr?: string): number {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return 30;
  }
  const [yStr, mStr] = dateStr.split("-");
  const year = Number(yStr);
  const month = Number(mStr);
  if (!year || !month) return 30;
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function isDateWithinPromotionRange(dateKey: string, promotion?: any): boolean {
  if (!promotion || !/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return true;
  const start = promotion.start_date
    ? String(promotion.start_date).slice(0, 10)
    : "";
  const end = promotion.end_date ? String(promotion.end_date).slice(0, 10) : "";
  if (start && dateKey < start) return false;
  if (end && dateKey > end) return false;
  return true;
}

function resolveReportPromotion(
  report: any,
  promotionsById: Map<string, any>,
  linkedStoreTarget: any,
  scopedTargets: any[],
  context: {
    user_id: unknown;
    store_code: unknown;
    account?: unknown;
    company_tag?: unknown;
  },
  dateKey: string,
  staffGroup?: unknown,
) {
  const reportPromotion = report.promotion_id
    ? promotionsById.get(String(report.promotion_id))
    : null;
  if (reportPromotion) return reportPromotion;
  if (report.promotion_id) return null;

  const matchingPromotions = getApplicableTargetPromotionIds(
    scopedTargets,
    context,
  )
    .map((promotionId) => promotionsById.get(promotionId))
    .filter(
      (promotion) =>
        promotion &&
        isDateWithinPromotionRange(dateKey, promotion) &&
        matchesPromotionTarget(promotion, context) &&
        matchesPromotionStaffGroup(promotion, staffGroup),
    );

  if (matchingPromotions.length === 1) return matchingPromotions[0];
  if (matchingPromotions.length > 1) return null;

  const linkedPromotion = linkedStoreTarget?.promotion_id
    ? promotionsById.get(String(linkedStoreTarget.promotion_id))
    : null;
  return linkedPromotion && isDateWithinPromotionRange(dateKey, linkedPromotion)
    ? linkedPromotion
    : null;
}

function prepareMonthlyRules(
  rules: any,
  dayShare: number,
  calculationPeriod: string,
) {
  if (!rules) return rules;
  if (calculationPeriod !== "MONTHLY") {
    return prorateCommissionRules(rules, dayShare);
  }

  // หากตั้ง payout ใน tiers เป็นยอดระดับเดือน (เช่น >= 1000) ให้ใช้ยอดเต็มตามกติกาแคมเปญโดยไม่ลดทอนซ้ำ
  const maxTierPayout = Math.max(
    0,
    ...(Array.isArray(rules.tiers)
      ? rules.tiers.map((t: any) => Number(t.payout || 0))
      : [0]),
  );
  if (maxTierPayout >= 1000) {
    return rules;
  }

  return prorateCommissionRules(rules, dayShare);
}

// 11. 💰 ดึงรายงานสรุปเงินเดือน (Admin Salary Summary Report)
export async function getAdminSalarySummaryReportAction(params?: {
  startDate?: string;
  endDate?: string;
  includeKpi?: boolean;
  commissionStartDate?: string;
  commissionEndDate?: string;
  kpiPeriodMonth?: string;
  storeCodes?: string[];
  promotionId?: string;
}) {
  try {
    if (params?.storeCodes && params.storeCodes.length === 0) {
      return { success: true, data: [] };
    }
    const supabase = await getAdminClientInstance();

    const expenseRes = await getAdminAttendanceExpenseReportAction(params);
    if (!expenseRes.success) throw new Error(expenseRes.message);
    const attendanceLogs = expenseRes.data || [];

    const defaultPrevMonth = getPreviousCalendarMonthRange(
      params?.endDate || params?.startDate,
    );
    const commissionStartDate =
      params?.commissionStartDate ||
      (params?.startDate && params?.endDate
        ? params.startDate
        : defaultPrevMonth.startDate);
    const commissionEndDate =
      params?.commissionEndDate ||
      (params?.startDate && params?.endDate
        ? params.endDate
        : defaultPrevMonth.endDate);

    const commissionAttendanceRes = await getAdminAttendanceExpenseReportAction(
      {
        startDate: commissionStartDate,
        endDate: commissionEndDate,
        storeCodes: params?.storeCodes,
      },
    );
    if (!commissionAttendanceRes.success) {
      throw new Error(commissionAttendanceRes.message);
    }
    const commissionAttendanceLogs = commissionAttendanceRes.data || [];

    let reportPromotionFilterIds: string[] | null = null;
    if (params?.promotionId) {
      const { data: selectedPromotion, error: selectedPromotionError } =
        await supabase
          .from("promotions")
          .select("id, commission_plan_id")
          .eq("id", params.promotionId)
          .maybeSingle();
      if (selectedPromotionError) throw selectedPromotionError;
      if (selectedPromotion?.commission_plan_id) {
        const { data: linkedPromotions, error: linkedPromotionsError } =
          await supabase
            .from("promotions")
            .select("id")
            .eq("commission_plan_id", selectedPromotion.commission_plan_id);
        if (linkedPromotionsError) throw linkedPromotionsError;
        reportPromotionFilterIds = (linkedPromotions || []).map((promo: any) =>
          String(promo.id),
        );
      }
    }

    const dailyReports: any[] = [];
    const pageSize = 1000;
    for (let offset = 0; ; offset += pageSize) {
      let reportsQuery = supabase
        .from("pg_daily_activity_reports")
        .select("*, pg_daily_report_products (*)")
        .order("id", { ascending: true })
        .range(offset, offset + pageSize - 1);

      if (commissionStartDate) {
        reportsQuery = reportsQuery.gte("report_date", commissionStartDate);
      }
      if (commissionEndDate) {
        reportsQuery = reportsQuery.lte("report_date", commissionEndDate);
      }
      if (params?.storeCodes) {
        reportsQuery = reportsQuery.in("store_code", params.storeCodes);
      }
      if (params?.promotionId) {
        reportsQuery = reportPromotionFilterIds?.length
          ? reportsQuery.in("promotion_id", reportPromotionFilterIds)
          : reportsQuery.eq("promotion_id", params.promotionId);
      }

      const { data: batch, error: reportsError } = await reportsQuery;
      if (reportsError) throw reportsError;
      dailyReports.push(...(batch || []));
      if (!batch || batch.length < pageSize) break;
    }

    const { data: promotionRows, error: promotionRowsError } = await supabase
      .from("promotions")
      .select(`
      id,
        campaign_title,
      commission_plan_id,
      staff_group,
      target_type,
      target_value,
      calculation_period,
      start_date,
      end_date,
      is_active,
      commission_rules,
      track_gift_inventory,
      gift_items,
      items:promotion_items(
        id,
        promotion_id,
        product_code,
        item_scope,
        target_qty,
        credit_factor,
        products(barcode, descriptions, sku_code)
      )
    `);
    if (promotionRowsError) throw promotionRowsError;
    const promotionsById = new Map(
      (promotionRows || []).map((promotion: any) => [
        String(promotion.id),
        promotion,
      ]),
    );
    const { data: commissionPlanRows, error: commissionPlansError } =
      await supabase
        .from("commission_plans")
        .select("id, name, target_qty, commission_rules");
    if (commissionPlansError) throw commissionPlansError;
    const commissionPlansById = new Map(
      (commissionPlanRows || []).map((plan: any) => [
        String(plan.id),
        plan,
      ]),
    );
    const { data: storeTargetRows, error: storeTargetError } = await supabase
      .from("store_targets")
      .select("*");
    if (storeTargetError) throw storeTargetError;
    const { data: scopedTargetRows, error: scopedTargetError } = await supabase
      .from("performance_targets")
      .select("*");
    if (scopedTargetError) throw scopedTargetError;
    const storeTargetsByPromotion = new Map<string, any>();
    const storeTargetsByStore = new Map<string, any>();
    const monthlyStoreTargetsByStore = new Map<string, any>();
    for (const target of storeTargetRows || []) {
      const storeCode = String(target.store_code || "").trim();
      if (!storeCode) continue;
      storeTargetsByStore.set(storeCode, target);
      if (target.promotion_id != null) {
        storeTargetsByPromotion.set(
          `${storeCode}:${target.promotion_id}`,
          target,
        );
      }
      if (
        String(target.calculation_period || "").toUpperCase() === "MONTHLY" &&
        !monthlyStoreTargetsByStore.has(storeCode)
      ) {
        monthlyStoreTargetsByStore.set(storeCode, target);
      }
    }

    const { data: storeAccounts, error: storeAccountsError } = await supabase
      .from("pg_stores")
      .select("store_code, account, company_tag");
    if (storeAccountsError) throw storeAccountsError;
    const storeAccountLookup = new Map<string, string>();
    const storeCompanyTagLookup = new Map<string, string>();
    for (const store of storeAccounts || []) {
      if (store.store_code == null) continue;
      const storeCode = String(store.store_code).trim();
      storeAccountLookup.set(storeCode, store.account || "");
      storeCompanyTagLookup.set(storeCode, store.company_tag || "");
    }

    let commissionPoolReports = dailyReports;
    if (params?.storeCodes) {
      commissionPoolReports = [];
      for (let offset = 0; ; offset += pageSize) {
        let poolQuery = supabase
          .from("pg_daily_activity_reports")
          .select("*, pg_daily_report_products (*)")
          .order("id", { ascending: true })
          .range(offset, offset + pageSize - 1);
        if (commissionStartDate) {
          poolQuery = poolQuery.gte("report_date", commissionStartDate);
        }
        if (commissionEndDate) {
          poolQuery = poolQuery.lte("report_date", commissionEndDate);
        }
        if (params.promotionId) {
          poolQuery = reportPromotionFilterIds?.length
            ? poolQuery.in("promotion_id", reportPromotionFilterIds)
            : poolQuery.eq("promotion_id", params.promotionId);
        }
        const { data: batch, error: poolError } = await poolQuery;
        if (poolError) throw poolError;
        commissionPoolReports.push(...(batch || []));
        if (!batch || batch.length < pageSize) break;
      }
    }
    const reportUserIds = Array.from(
      new Set(
        commissionPoolReports
          .map((report: any) => Number(report.user_id))
          .filter((userId: number) => Number.isSafeInteger(userId) && userId > 0),
      ),
    );
    const userStaffGroupById = new Map<number, string>();
    if (reportUserIds.length > 0) {
      const { data: reportProfiles, error: reportProfilesError } =
        await supabase
          .from("user_profiles")
          .select("id, company_tag")
          .in("id", reportUserIds);
      if (reportProfilesError) throw reportProfilesError;
      for (const profile of reportProfiles || []) {
        userStaffGroupById.set(
          Number(profile.id),
          String(profile.company_tag || ""),
        );
      }
    }

    const commissionPlanReportsByUser = new Map<number, any[]>();
    for (const report of commissionPoolReports) {
      const userId = Number(report.user_id);
      const storeCode = String(report.store_code || "").trim();
      const reportDate = String(report.report_date || "").split("T")[0];
      const targetContext = {
        user_id: userId,
        store_code: storeCode,
        account: storeAccountLookup.get(storeCode),
        company_tag: storeCompanyTagLookup.get(storeCode),
      };
      const reportPromotion = resolveReportPromotion(
        report,
        promotionsById,
        storeTargetsByStore.get(storeCode),
        scopedTargetRows || [],
        targetContext,
        reportDate,
        userStaffGroupById.get(userId),
      );
      const commissionPlanId = resolveCommissionPlanSettings(
        report,
        reportPromotion,
        null,
      ).planId;
      if (!commissionPlanId) continue;

      const planId = String(commissionPlanId);
      const plan = commissionPlansById.get(planId);
      const currentSettings = resolveCommissionPlanSettings(
        report,
        reportPromotion,
        plan,
      );
      const targetQty = currentSettings.targetQty;
      const rules = currentSettings.rules;
      if (!rules || !Number.isFinite(targetQty) || targetQty <= 0) {
        throw new Error(
          `แผนคอมมิชชั่น ${planId} ไม่มี Target หรือกติกาที่สมบูรณ์`,
        );
      }
      const productRows = Array.isArray(report.pg_daily_report_products)
        ? report.pg_daily_report_products
        : [];
      const creditedSales = productRows.reduce(
        (sum: number, product: any) => {
          if (
            String(product.item_scope || "OUR").toUpperCase() === "COMPETITOR"
          ) {
            return sum;
          }
          const quantity = Number(product.sales_qty || 0);
          const factor = getCurrentPromotionCreditFactor(
            product,
            reportPromotion,
          );
          if (!Number.isFinite(quantity) || !Number.isFinite(factor)) {
            throw new Error(
              `ข้อมูลหน่วยนับสินค้าในรายงาน ${report.id} ไม่ถูกต้อง`,
            );
          }
          return sum + quantity * factor;
        },
        0,
      );
      const rows = commissionPlanReportsByUser.get(userId) || [];
      rows.push({
        userId,
        planId,
        planName: currentSettings.name,
        monthKey: reportDate.slice(0, 7),
        creditedSales,
        targetQty,
        rules,
        reportDate,
        storeCode: String(report.store_code || "").trim(),
      });
      commissionPlanReportsByUser.set(userId, rows);
    }

    const userSummaryMap = new Map<number, any>();

    const summaryAttendanceByUser = new Map<number, any>();
    for (const log of [...attendanceLogs, ...commissionAttendanceLogs]) {
      const userId = Number(log.userId);
      if (!summaryAttendanceByUser.has(userId)) {
        summaryAttendanceByUser.set(userId, log);
      }
    }

    summaryAttendanceByUser.forEach((log: any) => {
      const uId = Number(log.userId);
      if (!userSummaryMap.has(uId)) {
        userSummaryMap.set(uId, {
          userId: uId,
          empId: log.employeeId,
          employeeCode: log.employeeCode,
          username: log.username,
          companyTag: log.companyTag,
          displayName: log.displayName,
          storeCode: log.storeCode,
          storeName: log.storeName,
          account:
            storeAccountLookup.get(String(log.storeCode || "").trim()) || "",
          workDaysCount: 0,
          baseSalaryRate: log.baseSalaryRate,
          isMonthly: log.isMonthly,
          payrollCycle: log.payrollCycle,
          totalDailyWage: 0,
          dailyWageByDate: new Map<string, number>(),
          allSkuSalesQty: 0,
          workDaysByMonth: new Map<string, number>(),
          workDaysByStoreMonth: new Map<string, number>(),
          workDaysByAccountMonth: new Map<string, number>(),
          dailySalesByDate: new Map<string, number>(),
          promotionCommissionByDate: new Map<string, number>(),
          dailyTargetByDate: new Map<
            string,
            { targetQty: number; creditedSales: number }
          >(),
          dailyCampaignNamesByDate: new Map<string, Set<string>>(),
          monthlyTargetByDate: new Map<string, MonthlyTargetProgress>(),
          monthlyTargetSalesByScope: new Map<string, number>(),
          monthlyCampaignDates: new Set<string>(),
          monthlyPromotionPerformance: new Map<string, any>(),
          monthlyCommissionPlanReports:
            commissionPlanReportsByUser.get(uId) || [],
          monthlyCommissionPlanSelectedReports: [],
        });
      }
    });

    attendanceLogs.forEach((log: any) => {
      const uId = Number(log.userId);
      const userGroup = userSummaryMap.get(uId)!;
      userGroup.workDaysCount += log.dayValue;
      userGroup.totalDailyWage += log.dailyWage;

      if (log.checkInAt) {
        const dateKey = getIctDateStr(log.checkInAt);
        if (!log.isMonthly) {
          userGroup.dailyWageByDate.set(
            dateKey,
            (userGroup.dailyWageByDate.get(dateKey) || 0) + log.dailyWage,
          );
        }
      }
    });

    commissionAttendanceLogs.forEach((log: any) => {
      const userGroup = userSummaryMap.get(Number(log.userId));
      if (!userGroup || !log.checkInAt) return;

      const monthKey = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Bangkok",
        year: "numeric",
        month: "2-digit",
      }).format(new Date(log.checkInAt));
      const storeCode = String(log.storeCode || "").trim();
      const accountKey = String(storeAccountLookup.get(storeCode) || "")
        .trim()
        .toLowerCase();
      const dayValue = Number(log.dayValue || 0);
      userGroup.workDaysByMonth.set(
        monthKey,
        (userGroup.workDaysByMonth.get(monthKey) || 0) + dayValue,
      );
      if (storeCode) {
        const storeMonthKey = `${storeCode}:${monthKey}`;
        userGroup.workDaysByStoreMonth.set(
          storeMonthKey,
          (userGroup.workDaysByStoreMonth.get(storeMonthKey) || 0) + dayValue,
        );
      }
      if (accountKey) {
        const accountMonthKey = `${accountKey}:${monthKey}`;
        userGroup.workDaysByAccountMonth.set(
          accountMonthKey,
          (userGroup.workDaysByAccountMonth.get(accountMonthKey) || 0) +
            dayValue,
        );
      }
    });

    [...(dailyReports || [])]
      .sort((left: any, right: any) =>
        String(left.report_date || "").localeCompare(
          String(right.report_date || ""),
        ) || Number(left.id) - Number(right.id),
      )
      .forEach((rep: any) => {
      const uId = Number(rep.user_id);
      if (!userSummaryMap.has(uId)) return;

      const totalSalesQty = getReportTotalSalesQty(rep);
      const userGroup = userSummaryMap.get(uId)!;

      userGroup.allSkuSalesQty += totalSalesQty;
      const reportDate = String(rep.report_date || "").split("T")[0];
      const dateKey = reportDate || `report-${rep.id}`;
      const currentDailySales = userGroup.dailySalesByDate.get(dateKey) || 0;
      userGroup.dailySalesByDate.set(
        dateKey,
        currentDailySales + totalSalesQty,
      );

      const storeKey = String(rep.store_code || "").trim();
      const linkedStoreTarget = storeTargetsByStore.get(storeKey) || null;
      const targetContext = {
        user_id: uId,
        store_code: storeKey,
        account: storeAccountLookup.get(storeKey),
        company_tag: storeCompanyTagLookup.get(storeKey),
      };
      const promotion = resolveReportPromotion(
        rep,
        promotionsById,
        linkedStoreTarget,
        scopedTargetRows || [],
        targetContext,
        dateKey,
        userStaffGroupById.get(uId),
      );
      const commissionPlanId = resolveCommissionPlanSettings(
        rep,
        promotion,
        null,
      ).planId;
      const commissionPlan = commissionPlanId
        ? commissionPlansById.get(String(commissionPlanId))
        : null;
      const currentCommissionSettings = resolveCommissionPlanSettings(
        rep,
        promotion,
        commissionPlan,
      );
      const commissionPlanRules = currentCommissionSettings.rules;
      const commissionPlanTargetQty = currentCommissionSettings.targetQty;
      if (
        commissionPlanId &&
        (!commissionPlanRules ||
          !Number.isFinite(commissionPlanTargetQty) ||
          commissionPlanTargetQty <= 0)
      ) {
        throw new Error(
          `แผนคอมมิชชั่น ${commissionPlanId} ไม่มี Target หรือกติกาที่สมบูรณ์`,
        );
      }

      const scopedTarget = findApplicableTarget(
        scopedTargetRows || [],
        targetContext,
        promotion?.id || rep.promotion_id,
      );
      const legacyStoreTarget =
        (promotion?.id
          ? storeTargetsByPromotion.get(`${storeKey}:${promotion.id}`)
          : null) ||
        (!promotion ? linkedStoreTarget : null) ||
        (storeKey ? monthlyStoreTargetsByStore.get(storeKey) : null) ||
        null;
      const storeTarget = scopedTarget || legacyStoreTarget;
      const rules = commissionPlanId
        ? commissionPlanRules
        : promotion?.commission_rules || rep.promotion_commission_rules;
      const promotionItems = Array.isArray(promotion?.items)
        ? promotion.items.filter(
            (item: any) =>
              String(item.item_scope || "OUR").toUpperCase() !== "COMPETITOR",
          )
        : [];
      const promotionTargetQty = promotionItems.reduce(
        (sum: number, item: any) => sum + Number(item.target_qty || 0),
        0,
      );
      const reportProducts = Array.isArray(rep.pg_daily_report_products)
        ? rep.pg_daily_report_products
        : [];
      const snapshotTargetQty = reportProducts.reduce(
        (sum: number, product: any) =>
          String(product.item_scope || "OUR").toUpperCase() === "COMPETITOR"
            ? sum
            : sum + Number(product.promotion_target_qty || 0),
        0,
      );
      const calculationPeriod = String(
        commissionPlanId
          ? "MONTHLY"
          : promotion?.calculation_period ||
              storeTarget?.calculation_period ||
              "DAILY",
      ).toUpperCase();
      const staffGroup = String(promotion?.staff_group || "ALL").toUpperCase();
      const storeTargetPacks = storeTarget
        ? getStoreTargetPacks(storeTarget)
        : 0;
      const targetBaseQty = commissionPlanId
        ? commissionPlanTargetQty
        : scopedTarget
          ? storeTargetPacks
        : staffGroup === "BA"
          ? promotionTargetQty || storeTargetPacks || snapshotTargetQty
          : storeTargetPacks || promotionTargetQty || snapshotTargetQty;
      const targetQty = targetBaseQty;

      const creditedSales = reportProducts.reduce(
        (sum: number, product: any) => {
          if (
            String(product.item_scope || "OUR").toUpperCase() === "COMPETITOR"
          ) {
            return sum;
          }
          const factor = getCurrentPromotionCreditFactor(product, promotion);
          const quantity = Number(product.sales_qty || 0);
          if (!Number.isFinite(quantity) || !Number.isFinite(factor)) {
            throw new Error(
              `ข้อมูลหน่วยนับสินค้าในรายงาน ${rep.id} ไม่ถูกต้อง`,
            );
          }
          return sum + quantity * factor;
        },
        0,
      );

      if (rules && targetQty > 0) {
        if (calculationPeriod === "MONTHLY" && storeTargetPacks > 0) {
          const targetScopeType =
            normalizeTargetScopeType(
              storeTarget?.target_scope_type ?? storeTarget?.scope_type,
            ) || (storeTarget?.store_code ? "STORE_CODE" : null);
          const targetScopeValue = String(
            storeTarget?.target_scope_value ??
              storeTarget?.scope_value ??
              storeTarget?.store_code ??
              "",
          );
          if (targetScopeType && targetScopeValue) {
            const monthKey = dateKey.slice(0, 7);
            const promotionId = String(
              promotion?.id ||
                rep.promotion_id ||
                storeTarget?.promotion_id ||
                "standard-monthly",
            );
            recordMonthlyTargetProgress(
              userGroup.monthlyTargetSalesByScope,
              userGroup.monthlyTargetByDate,
              {
                date: dateKey,
                scopeKey: `${monthKey}:${promotionId}:${targetScopeType}:${targetScopeValue}`,
                targetQty: storeTargetPacks,
                creditedSales,
                campaignName:
                  promotion?.campaign_title ||
                  storeTarget?.promotion_name ||
                  "",
              },
            );
          }
        }
        if (calculationPeriod !== "MONTHLY") {
          const currentTarget = userGroup.dailyTargetByDate.get(dateKey) || {
            targetQty: 0,
            creditedSales: 0,
          };
          currentTarget.targetQty += targetQty;
          currentTarget.creditedSales += creditedSales;
          userGroup.dailyTargetByDate.set(dateKey, currentTarget);
          if (promotion?.campaign_title) {
            const campaignNames =
              userGroup.dailyCampaignNamesByDate.get(dateKey) ||
              new Set<string>();
            campaignNames.add(String(promotion.campaign_title));
            userGroup.dailyCampaignNamesByDate.set(dateKey, campaignNames);
          }
        }
        if (calculationPeriod === "MONTHLY") {
          const monthKey = dateKey.slice(0, 7);
          if (commissionPlanId) {
            userGroup.monthlyCampaignDates.add(dateKey);
            userGroup.monthlyCommissionPlanSelectedReports.push({
              userId: uId,
              planId: commissionPlanId,
              planName: commissionPlan?.name || rep.commission_plan_name || "",
              monthKey,
              creditedSales,
              targetQty: targetBaseQty,
              rules,
              reportDate: dateKey,
              storeCode: storeKey,
            });
            return;
          }
          const effectivePromoId = String(
            promotion?.id ||
              rep.promotion_id ||
              storeTarget?.promotion_id ||
              "standard-monthly",
          );
          const targetScopeType = "EMPLOYEE";
          const targetScopeValue = String(uId);
          const dayShare = 1;
          if (targetBaseQty <= 0) return;
          userGroup.monthlyCampaignDates.add(dateKey);
          const effectiveRules = prepareMonthlyRules(
            rules,
            dayShare,
            calculationPeriod,
          );
          const performanceKey = `${effectivePromoId}:${monthKey}:${targetScopeType}:${targetScopeValue}`;
          const currentPerformance = userGroup.monthlyPromotionPerformance.get(
            performanceKey,
          ) || {
            promotionId: effectivePromoId,
            monthKey,
            targetScopeType,
            targetScopeValue,
            targetScopeKeys: new Set<string>(),
            creditedSales: 0,
            targetQty: 0,
            rules: effectiveRules,
            lastDateKey: dateKey,
          };
          currentPerformance.creditedSales += creditedSales;
          const targetSource = scopedTarget || legacyStoreTarget;
          const targetScopeTypeForDedup =
            normalizeTargetScopeType(
              targetSource?.scope_type ?? targetSource?.target_scope_type,
            ) || (targetSource?.store_code ? "STORE_CODE" : null);
          const targetScopeValueForDedup = String(
            targetSource?.scope_value ??
              targetSource?.target_scope_value ??
              targetSource?.store_code ??
              "",
          );
          const targetScopeKey =
            targetScopeTypeForDedup && targetScopeValueForDedup
              ? `${targetScopeTypeForDedup}:${targetScopeValueForDedup}`
              : "PROMOTION";
          if (!currentPerformance.targetScopeKeys.has(targetScopeKey)) {
            currentPerformance.targetQty += targetBaseQty;
            currentPerformance.targetScopeKeys.add(targetScopeKey);
          }
          if (dateKey > currentPerformance.lastDateKey) {
            currentPerformance.lastDateKey = dateKey;
          }
          userGroup.monthlyPromotionPerformance.set(
            performanceKey,
            currentPerformance,
          );
        } else {
          const commissionResult = calculatePromotionCommission(
            creditedSales,
            targetQty,
            rules,
          );
          const currentPromotionCommission =
            userGroup.promotionCommissionByDate.get(dateKey) || 0;
          userGroup.promotionCommissionByDate.set(
            dateKey,
            currentPromotionCommission + commissionResult.incentiveAmount,
          );
        }
      }
    });

    const summaryList = await Promise.all(
      Array.from(userSummaryMap.values()).map(async (item) => {
        const dailyCommissionResults = await Promise.all(
          (
            Array.from(item.dailySalesByDate.entries()) as [string, number][]
          ).map(async ([dateKey, dailyPacks]: [string, number]) => {
            const configuredPayout =
              item.promotionCommissionByDate.get(dateKey);
            const hasMonthlyCampaign = item.monthlyCampaignDates.has(dateKey);
            return configuredPayout !== undefined
              ? {
                  incentiveAmount: configuredPayout,
                  tierStatus: "คำนวณตามกติกาแคมเปญ",
                }
              : hasMonthlyCampaign
                ? { incentiveAmount: 0, tierStatus: "" }
                : calculateBigCCommission(dailyPacks);
          }),
        );
        const monthlyCommissionResults = Array.from(
          item.monthlyPromotionPerformance.values(),
        ).map((performance: any) => ({
          ...calculatePromotionCommission(
            performance.creditedSales,
            performance.targetQty,
            performance.rules,
          ),
          ...performance,
        }));
        const selectedPlanPerformanceByKey = new Map(
          aggregateCommissionPlanReports(
            item.monthlyCommissionPlanSelectedReports,
          ).map((performance) => [
            `${performance.commissionPlanId}:${performance.monthKey}`,
            performance,
          ]),
        );
        const pooledCommissionPlanResults = aggregateCommissionPlanReports(
          item.monthlyCommissionPlanReports,
        ).flatMap((performance) => {
          const fullCommission = calculatePromotionCommission(
            performance.creditedSales,
            performance.targetQty,
            performance.rules,
          );
          const selectedPerformance = selectedPlanPerformanceByKey.get(
            `${performance.commissionPlanId}:${performance.monthKey}`,
          );
          let commissionAmount = fullCommission.incentiveAmount;
          let creditedSales = performance.creditedSales;
          let lastDateKey = performance.lastDateKey;
          if (params?.storeCodes) {
            if (!selectedPerformance) return [];
            const storeAllocations = allocateCommissionByStore(
              fullCommission.incentiveAmount,
              performance.creditedSalesByStore,
              performance.creditedSales,
            );
            commissionAmount = params.storeCodes.reduce(
              (sum, storeCode) =>
                sum + (storeAllocations.get(String(storeCode).trim()) || 0),
              0,
            );
            creditedSales = selectedPerformance.creditedSales;
            lastDateKey = selectedPerformance.lastDateKey;
          }

          return [
            {
              ...fullCommission,
              ...performance,
              creditedSales,
              incentiveAmount: commissionAmount,
              totalEarning: commissionAmount,
              lastDateKey,
              tierStatus: params?.storeCodes
                ? `${performance.commissionPlanName || "แผนคอมมิชชั่น"} · ยอดรวมแผน ${fullCommission.incentiveAmount.toLocaleString()}฿ · จัดสรร ${commissionAmount.toLocaleString()}฿`
                : `${performance.commissionPlanName || "แผนคอมมิชชั่น"} · ${fullCommission.tierStatus}`,
            },
          ];
        });
        monthlyCommissionResults.push(...pooledCommissionPlanResults);
        const totalCommission = [
          ...dailyCommissionResults,
          ...monthlyCommissionResults,
        ].reduce((sum, result) => sum + result.incentiveAmount, 0);

        const dailyBreakdown = new Map<string, any>();
        for (const [dateKey, salesQty] of item.dailySalesByDate.entries()) {
          const target = item.dailyTargetByDate.get(dateKey);
          const hasMonthlyCampaign = item.monthlyCampaignDates.has(dateKey);
          const configuredPayout = item.promotionCommissionByDate.get(dateKey);
          const commission =
            configuredPayout !== undefined
              ? configuredPayout
              : hasMonthlyCampaign
                ? 0
                : (await calculateBigCCommission(salesQty)).incentiveAmount;
          const targetQty =
            target?.targetQty ??
            item.monthlyTargetByDate.get(dateKey)?.targetQty ??
            (hasMonthlyCampaign ? null : 40);
          const creditedSales =
            target?.creditedSales ??
            item.monthlyTargetByDate.get(dateKey)?.creditedSales ??
            (hasMonthlyCampaign ? 0 : salesQty);
          const monthlyTargetProgress = item.monthlyTargetByDate.get(dateKey);
          dailyBreakdown.set(dateKey, {
            date: dateKey,
            salesQty,
            baseWage: item.dailyWageByDate.get(dateKey) || 0,
            targetQty,
            creditedSales,
            planTargetQty: null,
            planCreditedSales: null,
            campaignName: monthlyTargetProgress
              ? Array.from(monthlyTargetProgress.campaignNames).join(", ")
              : Array.from(
                  item.dailyCampaignNamesByDate.get(dateKey) || [],
                ).join(", "),
            achievementPercent:
              targetQty && targetQty > 0
                ? Number(((creditedSales / targetQty) * 100).toFixed(2))
                : targetQty === 0
                  ? 0
                  : null,
            commission,
            targetPeriod: target
              ? "DAILY"
              : monthlyTargetProgress || hasMonthlyCampaign
                ? "MONTHLY"
                : "DAILY",
          });
        }
        for (const performance of monthlyCommissionResults) {
          const detail = dailyBreakdown.get(performance.lastDateKey) || {
            date: performance.lastDateKey,
            salesQty: 0,
            targetQty: null,
            creditedSales: 0,
            achievementPercent: null,
            commission: 0,
            targetPeriod: "MONTHLY",
            planTargetQty: null,
            planCreditedSales: null,
            campaignName: "",
          };
          if (performance.commissionPlanId) {
            detail.planTargetQty =
              (detail.planTargetQty || 0) + performance.targetQty;
            detail.planCreditedSales =
              (detail.planCreditedSales || 0) + performance.creditedSales;
            if (!item.monthlyTargetByDate.has(performance.lastDateKey)) {
              detail.targetQty =
                (detail.targetQty || 0) + performance.targetQty;
              detail.creditedSales += performance.creditedSales;
              detail.achievementPercent =
                detail.targetQty > 0
                  ? Number(
                      (
                        (detail.creditedSales / detail.targetQty) *
                        100
                      ).toFixed(2),
                    )
                  : null;
            }
          } else {
            detail.targetQty = (detail.targetQty || 0) + performance.targetQty;
            detail.creditedSales += performance.creditedSales;
            detail.achievementPercent =
              detail.targetQty > 0
                ? Number(
                    (
                      (detail.creditedSales / detail.targetQty) *
                      100
                    ).toFixed(2),
                  )
                : null;
          }
          detail.commission += performance.incentiveAmount;
          detail.targetPeriod = "MONTHLY";
          dailyBreakdown.set(performance.lastDateKey, detail);
        }

        return {
          userId: item.userId,
          empId: item.empId,
          employeeCode: item.employeeCode,
          username: item.username,
          companyTag: item.companyTag,
          displayName: item.displayName,
          storeCode: item.storeCode,
          storeName: item.storeName,
          account:
            item.account ||
            storeAccountLookup.get(String(item.storeCode || "").trim()) ||
            "",
          workDaysCount: item.workDaysCount,
          baseSalaryRate: item.baseSalaryRate,
          isMonthly: item.isMonthly,
          payrollCycle: item.payrollCycle,
          totalDailyWage: item.totalDailyWage,
          totalSets: item.allSkuSalesQty,
          totalPacks: item.allSkuSalesQty,
          totalCommission,
          dailyBreakdown: Array.from(dailyBreakdown.values()).sort((a, b) =>
            a.date.localeCompare(b.date),
          ),
          totalKpiAmount: 0,
          tierStatus: [...dailyCommissionResults, ...monthlyCommissionResults]
            .filter((result) => result.tierStatus)
            .map((result) => result.tierStatus)
            .join(" / "),
          totalNetSalary: item.totalDailyWage + totalCommission,
        };
      }),
    );

    if (params?.includeKpi && params.kpiPeriodMonth) {
      const periodMonth = params.kpiPeriodMonth;
      const { data: kpiEntries, error: kpiError } = await supabase
        .from("ba_kpi_entries")
        .select("employee_id, employee_name, store_name, amount")
        .eq("period_month", periodMonth)
        .eq("status", "approved");
      if (kpiError) throw kpiError;

      const normalizeEmployeeId = (value: unknown) =>
        String(value ?? "")
          .trim()
          .toLowerCase();
      const summaryByEmployeeId = new Map<string, any>();
      const indexSummaryItem = (item: any) => {
        for (const value of [
          item.empId,
          item.employeeId,
          item.employeeCode,
          item.username,
        ]) {
          const key = normalizeEmployeeId(value);
          if (key) summaryByEmployeeId.set(key, item);
        }
      };
      summaryList.forEach(indexSummaryItem);
      for (const entry of kpiEntries || []) {
        const employeeId = String(entry.employee_id || "").trim();
        if (!employeeId) continue;
        const key = normalizeEmployeeId(employeeId);
        const amount = Number(entry.amount || 0);
        const matched = summaryByEmployeeId.get(key);
        if (matched) {
          matched.totalKpiAmount = (matched.totalKpiAmount || 0) + amount;
          matched.totalNetSalary += amount;
          continue;
        }

        const kpiOnlyItem = {
          userId: `ba-kpi:${key}`,
          empId: employeeId,
          employeeCode: employeeId,
          username: "",
          companyTag: "",
          displayName: entry.employee_name,
          storeCode: "",
          storeName: entry.store_name || "-",
          account: "",
          workDaysCount: 0,
          baseSalaryRate: 0,
          isMonthly: false,
          payrollCycle: "STANDARD",
          totalDailyWage: 0,
          totalSets: 0,
          totalPacks: 0,
          totalCommission: 0,
          dailyBreakdown: [],
          totalKpiAmount: amount,
          tierStatus: "",
          totalNetSalary: amount,
        };
        summaryList.push(kpiOnlyItem);
        indexSummaryItem(kpiOnlyItem);
      }

      const { data: approvedEvaluations, error: evaluationError } =
        await supabase
          .from("koe_kpi_evaluations")
          .select("target_user_id, amount")
          .eq("period_month", periodMonth)
          .eq("status", "approved");
      if (evaluationError) throw evaluationError;
      const evaluatedUserIds = Array.from(
        new Set(
          (approvedEvaluations || []).map((item: any) => item.target_user_id),
        ),
      );
      if (evaluatedUserIds.length) {
        const { data: evaluatedProfiles, error: evaluatedProfileError } =
          await supabase
            .from("user_profiles")
            .select("id, employee_id, username, display_name")
            .in("id", evaluatedUserIds);
        if (evaluatedProfileError) throw evaluatedProfileError;
        const profileById = new Map(
          (evaluatedProfiles || []).map((profile: any) => [
            String(profile.id),
            profile,
          ]),
        );
        for (const evaluation of approvedEvaluations || []) {
          const profile: any = profileById.get(
            String(evaluation.target_user_id),
          );
          if (!profile) continue;
          const employeeKeys = [profile.employee_id, profile.username]
            .map(normalizeEmployeeId)
            .filter(Boolean);
          if (!employeeKeys.length) continue;
          const primaryEmployeeKey = employeeKeys[0];
          const amount = Number(evaluation.amount || 0);
          const matched = employeeKeys
            .map((key) => summaryByEmployeeId.get(key))
            .find(Boolean);
          if (matched) {
            matched.totalKpiAmount = (matched.totalKpiAmount || 0) + amount;
            matched.totalNetSalary += amount;
          } else {
            const item = {
              userId: `koe-kpi:${primaryEmployeeKey}`,
              empId: profile.employee_id || profile.username,
              employeeCode: profile.employee_id || "",
              username: profile.username || "",
              companyTag: "",
              displayName: profile.display_name || profile.username,
              storeCode: "",
              storeName: "-",
              account: "",
              workDaysCount: 0,
              baseSalaryRate: 0,
              isMonthly: false,
              payrollCycle: "STANDARD",
              totalDailyWage: 0,
              totalSets: 0,
              totalPacks: 0,
              totalCommission: 0,
              dailyBreakdown: [],
              totalKpiAmount: amount,
              tierStatus: "",
              totalNetSalary: amount,
            };
            summaryList.push(item);
            indexSummaryItem(item);
          }
        }
      }
    }

    return { success: true, data: summaryList };
  } catch (error: any) {
    console.error("Get admin salary summary report error:", error);
    return { success: false, data: [], message: error.message };
  }
}

export async function getAdminUserSkuSalesReportAction(params?: {
  startDate?: string;
  endDate?: string;
}) {
  try {
    const supabase = await getAdminClientInstance();
    const reportTables = ["pg_daily_activity_reports", "pg_daily_reports"];
    let reports: any[] = [];
    let lastError: any = null;

    for (const tableName of reportTables) {
      let query = supabase
        .from(tableName)
        .select("*, pg_daily_report_products (*)");
      if (params?.startDate) query = query.gte("report_date", params.startDate);
      if (params?.endDate) query = query.lte("report_date", params.endDate);

      const result = await query;
      if (!result.error) {
        reports = result.data || [];
        lastError = null;
        break;
      }
      lastError = result.error;
    }

    if (lastError) throw lastError;

    const [
      userProfilesResult,
      profilesResult,
      storesResult,
      productsResult,
      promotionsResult,
    ] =
      await Promise.all([
        supabase
          .from("user_profiles")
          .select("id, display_name, username, employee_id"),
        supabase
          .from("profiles")
          .select("id, display_name, username, employee_id"),
        supabase.from("pg_stores").select("store_code, store_name"),
        supabase.from("products").select("*").order("id", { ascending: true }),
        supabase
          .from("promotions")
          .select("*, items:promotion_items(*, products(barcode))"),
      ]);

    const userLookup = new Map<string, any>();
    for (const profile of [
      ...(profilesResult.data || []),
      ...(userProfilesResult.data || []),
    ]) {
      if (profile?.id != null) userLookup.set(String(profile.id), profile);
    }

    const storeLookup = new Map<string, string>();
    for (const store of storesResult.data || []) {
      if (store?.store_code != null) {
        storeLookup.set(
          String(store.store_code).trim(),
          store.store_name || "",
        );
      }
    }

    let productCatalog = productsResult.data || [];
    if (productsResult.error || productCatalog.length === 0) {
      const fallbackProducts = await supabase
        .from("pg_products")
        .select("*")
        .order("id", { ascending: true });
      productCatalog = fallbackProducts.data || [];
    }

    const promotionsById = new Map(
      (promotionsResult.data || []).map((promotion: any) => [
        String(promotion.id),
        promotion,
      ]),
    );

    const productLookup = new Map<
      string,
      { key: string; barcode: string; skuCode: string; name: string }
    >();
    for (const product of productCatalog) {
      const barcode = String(product?.barcode ?? "").trim();
      if (!barcode) continue;
      const skuCode = String(product.sku_code ?? "").trim();
      productLookup.set(barcode, {
        key: skuCode || barcode,
        barcode,
        skuCode,
        name:
          product.descriptions || product.short_name || product.name || barcode,
      });
    }

    const users = new Map<string, any>();
    const usedProductBarcodes = new Set<string>();
    const addSale = (
      user: any,
      barcodeValue: unknown,
      quantityValue: unknown,
      priceValue: unknown,
      productName?: string,
      skuCodeValue?: unknown,
      dailySales?: any,
      storeSales?: any,
      creditFactorValue?: unknown,
    ) => {
      const barcode = String(barcodeValue ?? "").trim();
      const quantity = Number(quantityValue ?? 0);
      const price = Number(priceValue ?? 0);
      const creditFactor = Number(creditFactorValue ?? 1);
      if (!barcode || !Number.isFinite(quantity)) return;

      if (!productLookup.has(barcode)) {
        productLookup.set(barcode, {
          key: String(skuCodeValue ?? "").trim() || barcode,
          barcode,
          skuCode: String(skuCodeValue ?? "").trim(),
          name: productName || barcode,
        });
      } else {
        const existing = productLookup.get(barcode)!;
        productLookup.set(barcode, {
          ...existing,
          skuCode: existing.skuCode || String(skuCodeValue ?? "").trim(),
          key: existing.skuCode || String(skuCodeValue ?? "").trim() || barcode,
          name:
            existing.name === barcode && productName
              ? productName
              : existing.name,
        });
      }

      usedProductBarcodes.add(barcode);
      const productKey = productLookup.get(barcode)!.key;
      const current = user.salesBySku[productKey] || {
        quantity: 0,
        creditedQty: 0,
        amount: 0,
      };
      const creditedQty =
        Number.isFinite(creditFactor) && creditFactor >= 0
          ? quantity * creditFactor
          : 0;
      const amount = Number.isFinite(price) ? creditedQty * price : 0;
      current.quantity += quantity;
      current.creditedQty += creditedQty;
      current.amount += amount;
      user.salesBySku[productKey] = current;
      user.totalSalesQty += quantity;
      user.totalSalesAmount += amount;
      if (dailySales) {
        dailySales.salesQty += quantity;
        dailySales.salesAmount += amount;
      }
      if (storeSales) {
        const storeProduct = storeSales[productKey] || {
          quantity: 0,
          creditedQty: 0,
          amount: 0,
        };
        storeProduct.quantity += quantity;
        storeProduct.creditedQty += creditedQty;
        storeProduct.amount += amount;
        storeSales[productKey] = storeProduct;
      }
    };

    const legacySkuFields = [
      {
        barcode: "8858678423339",
        quantity: "sales_qty_green90",
        price: "price_our_green90",
        name: "มายด์ลักซูรี่ สีเขียว 90",
      },
      {
        barcode: "8858678423681",
        quantity: "sales_qty_blue90",
        price: "price_our_blue90",
        name: "มายด์ลักซูรี่ สีฟ้า 90",
      },
      {
        barcode: "8858678422875",
        quantity: "sales_qty_orange100",
        price: "price_our_orange100",
        name: "มายด์ลักซูรี่ สีส้ม 100",
      },
    ];

    for (const report of reports) {
      const userId = String(report.user_id ?? report.userId ?? "").trim();
      const key = userId || `unknown-${report.id}`;
      const profile = userLookup.get(userId);
      if (!users.has(key)) {
        users.set(key, {
          userId,
          empId: profile?.employee_id || profile?.username || userId,
          displayName:
            report.user_name ||
            profile?.display_name ||
            profile?.username ||
            (userId ? `PG-${userId}` : "ไม่ระบุพนักงาน"),
          stores: new Set<string>(),
          salesBySku: {},
          dailySalesByDate: new Map<string, any>(),
          totalSalesQty: 0,
          totalSalesAmount: 0,
        });
      }

      const user = users.get(key)!;
      const storeCode = String(report.store_code ?? "").trim();
      const storeName =
        report.store_name || storeLookup.get(storeCode) || storeCode;
      if (storeName) user.stores.add(storeName);
      const reportDate = String(report.report_date || "").split("T")[0];
      const dailySales = user.dailySalesByDate.get(reportDate) || {
        date: reportDate,
        storeName,
        salesQty: 0,
        salesAmount: 0,
        stores: new Map<string, any>(),
      };
      const storeKey = storeCode || storeName || "ไม่ระบุสาขา";
      const storeSales = dailySales.stores.get(storeKey) || {
        storeCode,
        storeName: storeName || "ไม่ระบุสาขา",
        salesBySku: {},
      };
      dailySales.stores.set(storeKey, storeSales);
      user.dailySalesByDate.set(reportDate, dailySales);

      const productRows = Array.isArray(report.pg_daily_report_products)
        ? report.pg_daily_report_products
        : Array.isArray(report.products)
          ? report.products
          : [];

      const linkedPromotionId = String(report.promotion_id || "").trim();
      let matchedPromotion = linkedPromotionId
        ? promotionsById.get(linkedPromotionId) || null
        : null;
      if (!matchedPromotion) {
        matchedPromotion =
          (promotionsResult.data || []).find((promotion: any) => {
            if (
              promotion.start_date &&
              String(promotion.start_date) > reportDate
            ) {
              return false;
            }
            if (promotion.end_date && String(promotion.end_date) < reportDate) {
              return false;
            }
            return true;
          }) || null;
      }

      if (productRows.length > 0) {
        for (const product of productRows) {
          if (
            String(product.item_scope || "OUR").toUpperCase() === "COMPETITOR"
          ) {
            continue;
          }
          const barcode = String(product.barcode || "").trim();
          const promotionForProduct =
            matchedPromotion ||
            (promotionsResult.data || []).find((promotion: any) => {
              if (
                promotion.start_date &&
                String(promotion.start_date) > reportDate
              ) {
                return false;
              }
              if (promotion.end_date && String(promotion.end_date) < reportDate) {
                return false;
              }
              return (promotion.items || []).some(
                (item: any) =>
                  String(item.item_scope || "OUR").toUpperCase() !==
                    "COMPETITOR" &&
                  String(item.products?.barcode || item.barcode || "").trim() ===
                    barcode,
              );
            }) ||
            null;
          const creditFactor = getCurrentPromotionCreditFactor(
            product,
            promotionForProduct,
          );
          addSale(
            user,
            product.barcode,
            product.sales_qty ?? product.salesQty,
            product.price_our ?? product.priceOur,
            product.descriptions || product.name,
            product.sku_code,
            dailySales,
            storeSales.salesBySku,
            creditFactor,
          );
        }
      } else {
        for (const product of legacySkuFields) {
          addSale(
            user,
            product.barcode,
            report[product.quantity],
            report[product.price],
            product.name,
            undefined,
            dailySales,
            storeSales.salesBySku,
          );
        }
      }
    }

    const products = Array.from(usedProductBarcodes)
      .map((barcode) => productLookup.get(barcode)!)
      .sort((a, b) => a.key.localeCompare(b.key, "th"));
    const data = Array.from(users.values())
      .map((user) => ({
        ...user,
        storeName: Array.from(user.stores).join(", "),
        dailySalesByDate: Array.from(user.dailySalesByDate.values())
          .map((day: any) => ({
            ...day,
            stores: Array.from(day.stores.values()),
          }))
          .sort((a: any, b: any) => a.date.localeCompare(b.date)),
      }))
      .sort((a, b) => a.displayName.localeCompare(b.displayName, "th"));

    return { success: true, data, products };
  } catch (error: any) {
    console.error("Get admin user SKU sales report error:", error);
    return { success: false, data: [], products: [], message: error.message };
  }
}

// 12. 🛠️ ฟังก์ชันสำหรับ Admin แก้ไขเวลา Check-in / Check-out และสาขา
export async function updateAdminAttendanceLogAction(payload: {
  id: number;
  checkInAt?: string;
  checkOutAt?: string;
  storeCode?: string;
  storeName?: string;
}) {
  const supabase = await getAdminClientInstance();
  try {
    const updateData: any = {};
    if (payload.checkInAt !== undefined)
      updateData.check_in_at = payload.checkInAt;
    if (payload.checkOutAt !== undefined)
      updateData.check_out_at = payload.checkOutAt;
    if (payload.storeCode !== undefined)
      updateData.store_code = payload.storeCode;
    if (payload.storeName !== undefined)
      updateData.store_name = payload.storeName;

    const { error } = await supabase
      .from("pg_attendance_logs")
      .update(updateData)
      .eq("id", payload.id);

    if (error) throw error;
    return { success: true, message: "อัปเดตข้อมูลเวลาทำงานเรียบร้อยแล้ว" };
  } catch (error: any) {
    console.error("Update attendance log error:", error);
    return {
      success: false,
      message: error.message || "ไม่สามารถแก้ไขข้อมูลได้",
    };
  }
}

export async function getAdminAttendanceEntryOptionsAction() {
  try {
    const supabase = await getAdminClientInstance();
    const usersResult = await supabase
      .from("user_profiles")
      .select("id, display_name, employee_id, username")
      .eq("is_active", true)
      .order("display_name");
    if (usersResult.error) throw usersResult.error;
    return {
      success: true as const,
      users: usersResult.data || [],
    };
  } catch (error: any) {
    return {
      success: false as const,
      users: [],
      message: error.message || "โหลดรายชื่อพนักงานและร้านค้าไม่สำเร็จ",
    };
  }
}

export async function getAdminAttendanceStoresForUserAction(
  userId: number,
  requestedSource: "assigned" | "master" = "assigned",
) {
  try {
    const supabase = await getAdminClientInstance();
    if (!Number.isSafeInteger(userId) || userId <= 0)
      throw new Error("ไม่พบพนักงานที่เลือก");
    const { data: user, error: userError } = await supabase
      .from("user_profiles")
      .select("id, username")
      .eq("id", userId)
      .eq("is_active", true)
      .maybeSingle();
    if (userError) throw userError;
    if (!user) throw new Error("ไม่พบพนักงานที่เปิดใช้งาน");

    const username = String(user.username || "").trim();
    let hasAssignedStores = false;
    if (username) {
      const { data: assignedStores, error: assignedError } = await supabase
        .from("pg_stores")
        .select("store_code, store_name")
        .eq("mer_code", username)
        .eq("is_active", true)
        .order("store_name");
      if (assignedError) throw assignedError;
      hasAssignedStores = Boolean(assignedStores?.length);
      if (assignedStores?.length && requestedSource === "assigned")
        return {
          success: true as const,
          stores: assignedStores,
          source: "assigned" as const,
          hasAssignedStores: true,
        };
    }

    const masterStores: Array<{ store_code: string; store_name: string }> = [];
    for (let offset = 0; ; offset += 1000) {
      const { data, error } = await supabase
        .from("stores")
        .select("store_code, store_name")
        .eq("is_active", true)
        .order("store_name")
        .range(offset, offset + 999);
      if (error) throw error;
      masterStores.push(...(data || []));
      if (!data || data.length < 1000) break;
    }
    return {
      success: true as const,
      stores: masterStores,
      source: "master" as const,
      hasAssignedStores,
    };
  } catch (error: any) {
    return {
      success: false as const,
      stores: [],
      source: "assigned" as const,
      hasAssignedStores: false,
      message: error.message || "โหลดรายชื่อสาขาไม่สำเร็จ",
    };
  }
}

export async function createAdminAttendanceLogAction(payload: {
  userId: number;
  storeCode: string;
  storeName: string;
  checkInAt: string;
  checkOutAt?: string | null;
  checkInImage?: string;
  checkOutImage?: string;
  note: string;
}) {
  try {
    const actor = await requireAdminSession();
    const supabase = getServerDatabase();
    const userId = Number(payload.userId);
    const storeCode = String(payload.storeCode || "").trim();
    let storeName = String(payload.storeName || "").trim();
    const note = String(payload.note || "").trim();
    const checkInMs = Date.parse(payload.checkInAt);
    const checkOutMs = payload.checkOutAt
      ? Date.parse(payload.checkOutAt)
      : null;
    if (
      !Number.isSafeInteger(userId) ||
      userId <= 0 ||
      !storeCode ||
      storeCode.length > 100 ||
      !storeName ||
      storeName.length > 200 ||
      note.length < 3 ||
      note.length > 1000 ||
      !Number.isFinite(checkInMs) ||
      (payload.checkOutAt && !Number.isFinite(checkOutMs)) ||
      (checkOutMs !== null && checkOutMs <= checkInMs)
    ) {
      throw new Error("กรุณาตรวจสอบพนักงาน ร้านค้า และช่วงเวลาที่ระบุ");
    }

    const { data: user, error: userError } = await supabase
      .from("user_profiles")
      .select("id, username")
      .eq("id", userId)
      .eq("is_active", true)
      .maybeSingle();
    if (userError) throw userError;
    if (!user) throw new Error("ไม่พบพนักงานที่เปิดใช้งาน");

    let selectedStore: { store_code: string; store_name: string } | null = null;
    const username = String(user.username || "").trim();
    if (username) {
      const { data: assignedStore, error } = await supabase
        .from("pg_stores")
        .select("store_code, store_name")
        .eq("mer_code", username)
        .eq("is_active", true);
      if (error) throw error;
      selectedStore =
        (assignedStore || []).find(
          (store) => String(store.store_code) === storeCode,
        ) || null;
    }
    if (!selectedStore) {
      const { data, error } = await supabase
        .from("stores")
        .select("store_code, store_name")
        .eq("store_code", storeCode)
        .eq("is_active", true)
        .maybeSingle();
      if (error) throw error;
      selectedStore = data;
    }
    if (!selectedStore)
      throw new Error("ไม่พบสาขานี้ในรายการพนักงานหรือ Master Stores");
    storeName = String(selectedStore.store_name || storeName).trim();

    const imageToUrl = async (
      dataUrl: string | undefined,
      kind: "checkin" | "checkout",
    ) => {
      if (!dataUrl) return null;
      const match = dataUrl.match(
        /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/,
      );
      if (!match) throw new Error("ไฟล์รูปต้องเป็น JPG, PNG หรือ WebP");
      const buffer = Buffer.from(match[2], "base64");
      if (!buffer.length || buffer.length > 750_000)
        throw new Error("รูปหลังบีบอัดต้องมีขนาดไม่เกิน 750 KB");
      const extension = match[1] === "jpeg" ? "jpg" : match[1];
      const fileName = `${userId}_${kind}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${extension}`;
      const { error } = await supabase.storage
        .from("pg-attendance-photos")
        .upload(fileName, buffer, {
          contentType: `image/${match[1]}`,
          upsert: false,
        });
      if (error) throw error;
      return supabase.storage
        .from("pg-attendance-photos")
        .getPublicUrl(fileName).data.publicUrl;
    };

    const [checkInImageUrl, checkOutImageUrl] = await Promise.all([
      imageToUrl(payload.checkInImage, "checkin"),
      imageToUrl(payload.checkOutImage, "checkout"),
    ]);
    const attendanceData = {
      user_id: userId,
      store_code: storeCode,
      store_name: storeName,
      check_in_at: new Date(checkInMs).toISOString(),
      check_out_at:
        checkOutMs === null ? null : new Date(checkOutMs).toISOString(),
      check_in_image_url: checkInImageUrl,
      check_out_image_url: checkOutImageUrl,
    };
    const { data: createdLog, error: attendanceError } = await supabase
      .from("pg_attendance_logs")
      .insert(attendanceData)
      .select("id")
      .single();
    if (attendanceError) throw attendanceError;

    const { error: auditError } = await supabase.from("koe_edit_audit").insert({
      actor_id: actor.id,
      employee_id: userId,
      record_type: "attendance",
      record_id: createdLog.id,
      before_data: {},
      after_data: { ...attendanceData, note },
      reason: note,
    });
    if (auditError) {
      await supabase
        .from("pg_attendance_logs")
        .delete()
        .eq("id", createdLog.id);
      throw auditError;
    }
    return { success: true as const };
  } catch (error: any) {
    return {
      success: false as const,
      message: error.message || "เพิ่มข้อมูลเวลาเข้างานย้อนหลังไม่สำเร็จ",
    };
  }
}

// 13. 🛠️ ฟังก์ชันสำหรับ Admin บันทึกรายงานย้อนหลัง พร้อมระบบแปลง Base64 และอัปโหลดรูปภาพ
export async function adminSaveReportWithImagesAction(payload: any) {
  try {
    const supabase = await getAdminClientInstance();
    const competitorPrices = normalizeCompetitorPrices(
      payload.competitorPrices,
    );
    const giftReceipts = (payload.promotionGiftReceipts || []).filter(
      (receipt: any) => Number(receipt.quantity) > 0,
    );
    if (
      giftReceipts.some(
        (receipt: any) => !Number.isInteger(Number(receipt.quantity)),
      )
    ) {
      throw new Error("จำนวนรับของแถมต้องเป็นจำนวนเต็ม");
    }
    if (giftReceipts.length > 0) {
      if (!payload.promotionId) {
        throw new Error("กรุณาเลือกรอบโปรโมชั่นก่อนบันทึกยอดรับของแถม");
      }
      const { data: promotion, error: promotionError } = await supabase
        .from("promotions")
        .select("track_gift_inventory, gift_items")
        .eq("id", String(payload.promotionId))
        .maybeSingle();
      if (promotionError) throw promotionError;
      if (
        !promotion?.track_gift_inventory ||
        giftReceipts.some(
          (receipt: any) =>
            !(promotion.gift_items || []).some(
              (gift: any) => gift.key === receipt.giftKey,
            ),
        )
      ) {
        throw new Error("ไม่พบรายการของแถมในรอบโปรโมชั่นที่เลือก");
      }
    }
    const BUCKET_NAME = "pg-attendance-photos";

    const finalPhotos: any[] = [];
    const uploadProductImage = async (
      image: unknown,
      barcode: string,
      field: string,
    ) => {
      if (typeof image !== "string" || !image.startsWith("data:image/")) {
        return typeof image === "string" ? image : "";
      }

      const [metadata, encodedImage] = image.split(",", 2);
      const extension =
        metadata.match(/^data:image\/([a-zA-Z0-9.+-]+);base64$/)?.[1] || "jpeg";
      const buffer = Buffer.from(encodedImage || "", "base64");
      const safeBarcode = barcode.replace(/[^a-zA-Z0-9_-]/g, "_");
      const fileName = `admin_${payload.storeCode}_${safeBarcode}_${field}_${Date.now()}_${Math.random().toString(36).substring(7)}.${extension}`;
      const filePath = `reports/${fileName}`;
      const { error } = await supabase.storage
        .from(BUCKET_NAME)
        .upload(filePath, buffer, {
          contentType: `image/${extension}`,
          upsert: false,
        });

      if (error) throw error;

      const { data } = supabase.storage
        .from(BUCKET_NAME)
        .getPublicUrl(filePath);
      return data.publicUrl;
    };

    for (const photo of payload.activityPhotos || []) {
      if (photo.url && photo.url.startsWith("data:image")) {
        try {
          const base64Data = photo.url.split(",")[1];
          const buffer = Buffer.from(base64Data, "base64");
          const ext = photo.url.split(";")[0].split("/")[1] || "jpg";
          const fileName = `admin_${payload.storeCode}_${Date.now()}_${Math.random().toString(36).substring(7)}.${ext}`;
          const filePath = `reports/${fileName}`;

          const { error } = await supabase.storage
            .from(BUCKET_NAME)
            .upload(filePath, buffer, {
              contentType: `image/${ext}`,
              upsert: false,
            });

          if (error) {
            console.error("Storage upload error:", error);
            continue;
          }

          const { data: pubData } = supabase.storage
            .from(BUCKET_NAME)
            .getPublicUrl(filePath);

          finalPhotos.push({
            url: pubData.publicUrl,
            type: photo.type,
            label: photo.label,
          });
        } catch (err) {
          console.error("Base64 process error:", err);
        }
      } else {
        finalPhotos.push(photo);
      }
    }

    const dbData = {
      report_date: payload.reportDateInput,
      user_id: payload.userId,
      store_code: payload.storeCode,
      promotion_id: payload.promotionId ? String(payload.promotionId) : null,
      promotion_gift_given: Object.fromEntries(
        Object.entries(payload.promotionGiftGiven || {})
          .map(([giftKey, quantity]) => [
            giftKey,
            Math.max(0, Math.floor(Number(quantity) || 0)),
          ])
          .filter(([, quantity]) => Number(quantity) > 0),
      ),
      traffic_count: payload.trafficCount,
      approach_count: payload.approachCount,
      closed_sales_count: payload.closedSalesCount,
      price_comp_cellox: payload.priceCompCellox,
      price_comp_kleenex: payload.priceCompKleenex,
      price_comp_paseo: payload.priceCompPaseo,
      competitor_prices: competitorPrices,
      ...competitorPrices,
      feedback_store: payload.feedbackStore,
      competitor_promotion: payload.competitorPromotion,
      remark: payload.remark,
      activity_photos: finalPhotos,

      price_our_green90: payload.priceOurGreen90,
      stock_before_green90: payload.stockBeforeGreen90,
      sales_qty_green90: payload.salesQtyGreen90,
      stock_after_green90: payload.stockAfterGreen90,

      price_our_blue90: payload.priceOurBlue90,
      stock_before_blue90: payload.stockBeforeBlue90,
      sales_qty_blue90: payload.salesQtyBlue90,
      stock_after_blue90: payload.stockAfterBlue90,

      price_our_orange100: payload.priceOurOrange100,
      stock_before_orange100: payload.stockBeforeOrange100,
      sales_qty_orange100: payload.salesQtyOrange100,
      stock_after_orange100: payload.stockAfterOrange100,

      gift_orange_before: payload.giftOrangeBefore,
      gift_orange_given: payload.giftOrangeGiven,
      gift_orange_after: payload.giftOrangeBefore - payload.giftOrangeGiven,

      gift_nourish_before: payload.giftNourishBefore,
      gift_nourish_given: payload.giftNourishGiven,
      gift_nourish_after: payload.giftNourishBefore - payload.giftNourishGiven,
    };

    let reportId = payload.reportId ? Number(payload.reportId) : null;
    if (payload.reportId) {
      const { data, error } = await supabase
        .from("pg_daily_activity_reports")
        .update(dbData)
        .eq("id", reportId)
        .select("id")
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new Error("ไม่พบรายงาน หรือไม่มีสิทธิ์แก้ไขข้อมูลนี้");
    } else {
      const { data, error } = await supabase
        .from("pg_daily_activity_reports")
        .insert([dbData])
        .select("id")
        .single();
      if (error) throw error;
      reportId = data.id;
    }

    if (giftReceipts.length > 0) {
      const { error } = await supabase.from("promotion_gift_receipts").insert(
        giftReceipts.map((receipt: any) => ({
          promotion_id: Number(payload.promotionId),
          gift_key: receipt.giftKey,
          store_code: payload.storeCode,
          received_date: receipt.receivedDate || payload.reportDateInput,
          quantity: Number(receipt.quantity),
          created_by: payload.userId,
        })),
      );
      if (error) throw error;
    }

    if (reportId && Array.isArray(payload.products)) {
      const productRows = await Promise.all(
        payload.products
          .filter((product: any) => product?.barcode)
          .map(async (product: any) => {
            const barcode = String(product.barcode);
            const [imgProduct, imgShelf, imgStockScanner] = await Promise.all([
              uploadProductImage(
                product.imgProduct ??
                  product.img_product ??
                  product.img_product_base64,
                barcode,
                "product",
              ),
              uploadProductImage(
                product.imgShelf ??
                  product.img_shelf ??
                  product.img_shelf_base64,
                barcode,
                "shelf",
              ),
              uploadProductImage(
                product.imgStockScanner ??
                  product.img_stock_scanner ??
                  product.img_stock_scanner_base64,
                barcode,
                "scanner",
              ),
            ]);

            return {
              ...(product.id ? { id: Number(product.id) } : {}),
              report_id: reportId,
              barcode,
              descriptions: product.descriptions || "",
              item_scope: product.item_scope || "OUR",
              price_our: Number(product.priceOur ?? product.price_our ?? 0),
              competitor_price: Number(
                product.competitorPrice ?? product.competitor_price ?? 0,
              ),
              stock_before: Number(
                product.stockBefore ?? product.stock_before ?? 0,
              ),
              sales_qty: Number(product.salesQty ?? product.sales_qty ?? 0),
              stock_after: Number(
                product.stockAfter ?? product.stock_after ?? 0,
              ),
              img_product: imgProduct,
              img_shelf: imgShelf,
              img_stock_scanner: imgStockScanner,
            };
          }),
      );

      for (const product of productRows) {
        const productId = product.id;
        const productData = { ...product };
        delete productData.id;

        const { error } = productId
          ? await supabase
              .from("pg_daily_report_products")
              .update(productData)
              .eq("id", productId)
              .eq("report_id", reportId)
          : await supabase
              .from("pg_daily_report_products")
              .insert([{ ...productData, report_id: reportId }]);

        if (error) throw error;
      }
    }

    return { success: true };
  } catch (error: any) {
    console.error("Admin save report error:", error);
    return { success: false, message: error.message };
  }
}

// 14. 📌 ดึงรายชื่อสาขาที่ User ได้รับมอบหมายตามรอบจัดเชียร์ขายใน pg_user_store_schedules
export async function getAssignedStoresByUserAction(userId: number) {
  await requireUserOrAdminSession(userId);
  const supabase = await getClientInstance();
  try {
    const today = new Date().toISOString().split("T")[0];

    // 1. ค้นหารายชื่อ store_code ที่พนักงานได้รับมอบหมายตามรอบการเข้าเชียร์ขายในปัจจุบัน
    const { data: schedules } = await supabase
      .from("pg_user_store_schedules")
      .select("store_code, round_name")
      .eq("user_id", userId)
      .eq("is_active", true)
      .lte("start_date", today)
      .gte("end_date", today);

    let assignedCodes = schedules?.map((s) => s.store_code) || [];

    // 2. Query ดึงข้อมูลรายละเอียดสาขาจาก pg_stores
    let query = supabase
      .from("pg_stores")
      .select("id, store_code, store_name, area, company_tag, is_active")
      .eq("is_active", true);

    if (assignedCodes.length > 0) {
      query = query.in("store_code", assignedCodes);
    }

    const { data: stores, error } = await query.order("store_name", {
      ascending: true,
    });
    if (error) throw error;

    return { success: true, data: stores || [] };
  } catch (error: any) {
    console.error("getAssignedStoresByUserAction error:", error);
    return { success: false, data: [], message: error.message };
  }
}

// 15. 📦 ดึงรายการสินค้าทั้งหมดจากตาราง products (รองรับทั้งตาราง products และ pg_products)
export async function getProducts() {
  const supabase = await getClientInstance();
  try {
    let { data, error } = await supabase
      .from("products")
      .select("*")
      .order("id", { ascending: true });

    if (error || !data || data.length === 0) {
      // Fallback ไปตาราง pg_products หากตารางแรกไม่มีข้อมูล
      const res2 = await supabase
        .from("pg_products")
        .select("*")
        .order("id", { ascending: true });
      if (res2.error) throw res2.error;
      data = res2.data;
    }

    return { success: true, data: data || [] };
  } catch (error: any) {
    console.error("Get products error:", error);
    return { success: false, data: [], message: error.message };
  }
}

// ดึงรายงานเต็มแบบ Customer Portal แบบปลอดภัย โดยรองรับตารางปัจจุบันและ legacy
export async function getPromotionGiftReceiptsAction() {
  try {
    const supabase = await getCustomerPortalClientInstance();
    const { data, error } = await supabase
      .from("promotion_gift_receipts")
      .select("promotion_id, gift_key, store_code, received_date, quantity");
    if (error) throw error;

    const storeCodes = Array.from(
      new Set((data || []).map((row) => String(row.store_code))),
    );
    const { data: stores } = storeCodes.length
      ? await supabase
          .from("pg_stores")
          .select("store_code, store_name")
          .in("store_code", storeCodes)
          .order("id", { ascending: true })
      : { data: [] };
    const storeNames: Record<string, string> = {};
    for (const store of stores || []) {
      if (store.store_name && !storeNames[store.store_code]) {
        storeNames[store.store_code] = store.store_name;
      }
    }
    return { success: true, data: data || [], storeNames };
  } catch (error: any) {
    return { success: false, data: [], storeNames: {}, message: error.message };
  }
}

export async function getCustomerFullActivityReport() {
  try {
    const supabase = await getCustomerPortalClientInstance();
    const tableCandidates = ["pg_daily_activity_reports", "pg_daily_reports"];

    let rows: any[] = [];
    let lastError: any = null;

    for (const tableName of tableCandidates) {
      const { data, error } = await supabase
        .from(tableName)
        .select(
          `
          *,
          pg_daily_report_products (
            id,
            report_id,
            barcode,
            descriptions,
            item_scope,
            credit_factor,
            promotion_target_qty,
            competitor_price,
            price_our,
            stock_before,
            sales_qty,
            stock_after,
            img_product,
            img_shelf,
            img_stock_scanner,
            created_at
          )
        `,
        )
        .order("report_date", { ascending: false });

      if (!error) {
        rows = data || [];
        break;
      }

      lastError = error;
    }

    if (lastError && rows.length === 0) {
      console.error("Error fetching full customer activity report:", lastError);
      return { success: false, data: [] };
    }

    const userLookup = new Map<string, any>();
    const storeLookup = new Map<string, any>();

    const profileQueries = [
      supabase
        .from("user_profiles")
        .select("id, display_name, username, employee_id, company_tag"),
      supabase
        .from("profiles")
        .select("id, display_name, username, employee_id, company_tag"),
    ];

    const [userProfilesRes, profilesRes] = await Promise.all(profileQueries);
    const profileRows = [
      ...(userProfilesRes.data || []),
      ...(profilesRes.data || []),
    ];
    for (const profile of profileRows) {
      if (!profile) continue;
      userLookup.set(String(profile.id), profile);
      if (profile.username) userLookup.set(String(profile.username), profile);
    }

    const attendanceQuery = await supabase
      .from("pg_attendance_logs")
      .select("id, user_id, store_code, store_name, check_in_at")
      .order("check_in_at", { ascending: false });

    const attendanceRows = attendanceQuery.data || [];
    for (const log of attendanceRows) {
      const logAny = log as any;
      if (logAny?.user_id != null) {
        const key = String(logAny.user_id);
        if (!userLookup.has(key)) {
          userLookup.set(key, {
            id: logAny.user_id,
            display_name:
              logAny.user_name || logAny.display_name || `PG-${logAny.user_id}`,
            username: logAny.username || `PG-${logAny.user_id}`,
            employee_id: logAny.employee_id || `PG-${logAny.user_id}`,
          });
        }
      }
      if (logAny?.store_code) {
        storeLookup.set(String(logAny.store_code), {
          store_code: logAny.store_code,
          store_name: logAny.store_name,
        });
      }
    }

    const storeQueries = [
      supabase
        .from("pg_stores")
        .select("store_code, store_name, account, company_tag"),
      supabase.from("store_targets").select("*"),
      supabase.from("performance_targets").select("*"),
      supabase
        .from("promotions")
        .select("*, items:promotion_items(*, products(barcode, descriptions))"),
    ];

    const [storesRes, targetsRes, scopedTargetsRes, promotionsRes] =
      await Promise.all(storeQueries);
    if (scopedTargetsRes.error) throw scopedTargetsRes.error;
    const promotionList = (promotionsRes.data || []) as any[];
    const summarizePromotion = (promo: any) => {
      const ourItems = (promo?.items || []).filter(
        (item: any) => item.item_scope !== "COMPETITOR",
      );
      return {
        packs: ourItems.reduce(
          (sum: number, item: any) => sum + Number(item.target_qty || 0),
          0,
        ),
        revenue: ourItems.reduce(
          (sum: number, item: any) =>
            sum + Number(item.target_qty || 0) * (Number(item.price) || 0),
          0,
        ),
        name: String(promo?.campaign_title || ""),
      };
    };
    const normalizeKey = (value: unknown) =>
      String(value ?? "")
        .trim()
        .toLowerCase();
    const targetLookup = new Map<string, number>();
    const targetRevenueLookup = new Map<string, number>();
    const targetPromotionLookup = new Map<string, string>();
    const targetPromotionIdLookup = new Map<string, string>();
    for (const target of (targetsRes.data || []) as any[]) {
      if (!target?.store_code) continue;
      const code = String(target.store_code).trim();
      targetLookup.set(code, getStoreTargetPacks(target));
      if (target.promotion_id != null) {
        targetPromotionIdLookup.set(code, String(target.promotion_id));
      }
      const productRevenue = Array.from({ length: 10 }, (_, i) => {
        return (
          Number(target[`target${i + 1}`] || 0) *
          Number(target[`price${i + 1}`] || 0)
        );
      }).reduce((sum, value) => sum + value, 0);
      targetRevenueLookup.set(
        code,
        productRevenue > 0
          ? productRevenue
          : Number(target.target_revenue || 0),
      );
      if (target.promotion_name) {
        targetPromotionLookup.set(code, String(target.promotion_name));
      }
    }

    for (const item of storesRes.data || []) {
      if (!item?.store_code) continue;
      const key = String(item.store_code).trim();
      const existing = storeLookup.get(key);
      storeLookup.set(key, {
        ...existing,
        store_code: item.store_code,
        store_name: item.store_name || existing?.store_name || "",
        account: item.account || existing?.account || "",
        company_tag: item.company_tag || existing?.company_tag || "",
      });
    }

    for (const item of targetsRes.data || []) {
      if (!item?.store_code) continue;
      const key = String(item.store_code).trim();
      if (!storeLookup.has(key)) {
        storeLookup.set(key, { store_code: item.store_code, store_name: "" });
      }
    }

    const normalized = (rows || []).map((row: any) => {
      const userId = row.user_id ?? row.userId ?? row.userID ?? "";
      const linkedAttendanceMatch = row.attendance_log_id
        ? attendanceRows.find(
            (log: any) => String(log.id) === String(row.attendance_log_id),
          )
        : null;
      const attendanceMatch =
        linkedAttendanceMatch ||
        attendanceRows.find(
          (log: any) => String(log.user_id) === String(userId),
        ) ||
        null;

      const profileMatch =
        userLookup.get(String(userId)) ||
        userLookup.get(String(row.user_name ?? "")) ||
        null;

      const resolvedUserName =
        row.user_name ??
        row.userName ??
        profileMatch?.display_name ??
        profileMatch?.username ??
        (userId ? `PG-${userId}` : "");

      const resolvedStoreCode =
        row.store_code ?? row.storeCode ?? linkedAttendanceMatch?.store_code ?? "";
      const reportStore = storeLookup.get(String(resolvedStoreCode).trim());
      const resolvedStoreName =
        reportStore?.store_name ||
        row.store_name ||
        row.storeName ||
        (linkedAttendanceMatch?.store_code === resolvedStoreCode
          ? linkedAttendanceMatch?.store_name
          : "") ||
        (!resolvedStoreCode ? attendanceMatch?.store_name : "") ||
        "";
      const resolvedStoreAccount =
        row.account ??
        row.store_account ??
        reportStore?.account ??
        "";

      const directPhotoEntries: any[] = [];
      const directPhotoFields = [
        ["photo_staff_holding", "staff_holding", "พนักงานถือสินค้า"],
        ["photo_cheer_sales", "cheer_sales", "รูปยืนเชียร์"],
        [
          "photo_customer_basket_1",
          "customer_basket_1",
          "ถ่ายคู่กับลูกค้า/ตะกร้า #1",
        ],
        [
          "photo_customer_basket_2",
          "customer_basket_2",
          "ถ่ายคู่กับลูกค้า/ตะกร้า #2",
        ],
        ["photo_atmosphere_1", "atmosphere_1", "บรรยากาศหน้าร้าน #1"],
        ["photo_atmosphere_2", "atmosphere_2", "บรรยากาศหน้าร้าน #2"],
      ];

      for (const [fieldName, typeName, label] of directPhotoFields) {
        const photoUrl = row[fieldName];
        if (photoUrl && typeof photoUrl === "string" && photoUrl.trim()) {
          directPhotoEntries.push({
            url: photoUrl,
            type: typeName,
            label,
          });
        }
      }

      const productPhotoEntries: any[] = [];
      const productRows = Array.isArray(row.pg_daily_report_products)
        ? row.pg_daily_report_products
        : Array.isArray(row.products)
          ? row.products
          : [];

      for (const product of productRows) {
        if (!product || typeof product !== "object") continue;

        const productLabel =
          product.descriptions || product.barcode || "สินค้า";
        const photoFieldMap = [
          [product.img_product, "img_product", `รูปสินค้า: ${productLabel}`],
          [product.img_shelf, "img_shelf", `รูปเชลฟ์ชั้นวาง: ${productLabel}`],
          [
            product.img_stock_scanner,
            "img_stock_scanner",
            `รูปสแกนสต๊อก: ${productLabel}`,
          ],
        ];

        for (const [photoUrl, typeName, label] of photoFieldMap) {
          if (photoUrl && typeof photoUrl === "string" && photoUrl.trim()) {
            productPhotoEntries.push({
              url: photoUrl,
              type: typeName,
              label,
            });
          }
        }
      }

      const parsedPhotos = Array.isArray(row.activity_photos)
        ? row.activity_photos
        : parsePhotoArray(row.activity_photos ?? row.activityPhotos ?? []);

      const mergedPhotos = [
        ...parsedPhotos,
        ...directPhotoEntries,
        ...productPhotoEntries,
      ].filter(
        (p, index, arr) =>
          p?.url && arr.findIndex((item) => item?.url === p.url) === index,
      );

      const storedCompetitorPrices =
        row.competitor_prices && typeof row.competitor_prices === "object"
          ? row.competitor_prices
          : row.competitorPrices && typeof row.competitorPrices === "object"
            ? row.competitorPrices
            : {};
      const competitorPrices = normalizeCompetitorPrices({
        ...row,
        ...storedCompetitorPrices,
      });
      if (!competitorPrices.cellox_satin_4) {
        competitorPrices.cellox_satin_4 =
          Number(row.price_comp_cellox ?? row.compCellox) || 0;
      }
      if (!competitorPrices.kleenex_silky_4) {
        competitorPrices.kleenex_silky_4 =
          Number(row.price_comp_kleenex ?? row.compKleenex) || 0;
      }
      if (!competitorPrices.scott_safesoft_4) {
        competitorPrices.scott_safesoft_4 =
          Number(row.price_comp_paseo ?? row.compPaseo) || 0;
      }

      const reportDay = String(row.report_date ?? row.reportDate ?? "").slice(
        0,
        10,
      );
      const storeTargetKey = String(resolvedStoreCode).trim();
      const hasLegacyStoreTarget =
        (targetLookup.get(storeTargetKey) ?? 0) > 0 ||
        (targetRevenueLookup.get(storeTargetKey) ?? 0) > 0;
      const resolvedStore = storeLookup.get(storeTargetKey);
      const scopedTarget = findApplicableTarget(
        (scopedTargetsRes.data || []) as any[],
        {
          user_id: userId,
          store_code: resolvedStoreCode,
          account: resolvedStoreAccount || resolvedStore?.account,
          company_tag:
            resolvedStore?.company_tag || profileMatch?.company_tag,
        },
        row.promotion_id,
      );
      const withinPromotionDates = (promo: any) =>
        Boolean(
          promo &&
          (!promo.start_date ||
            !reportDay ||
            reportDay >= String(promo.start_date).slice(0, 10)) &&
          (!promo.end_date ||
            !reportDay ||
            reportDay <= String(promo.end_date).slice(0, 10)),
        );
      const reportPromotion = promotionList.find(
        (promo) =>
          row.promotion_id != null &&
          String(promo.id) === String(row.promotion_id),
      );
      const linkedPromotionId =
        String(scopedTarget?.promotion_id || "") ||
        targetPromotionIdLookup.get(storeTargetKey);
      const linkedPromotion = promotionList.find(
        (promo) =>
          linkedPromotionId != null && String(promo.id) === linkedPromotionId,
      );
      const matchedPromotion =
        reportPromotion ||
        (withinPromotionDates(linkedPromotion) ? linkedPromotion : null);
      const resolvedPromotionId =
        matchedPromotion?.id ?? row.promotion_id ?? null;
      const productsWithTargetCredit = productRows.map((product: any) => {
        const factor = getCurrentPromotionCreditFactor(
          product,
          matchedPromotion,
        );
        const quantity = Number(product?.sales_qty ?? product?.salesQty ?? 0);
        return {
          ...product,
          target_credit_factor: factor,
          target_credited_qty: quantity * factor,
        };
      });
      const promotionTarget = matchedPromotion
        ? summarizePromotion(matchedPromotion)
        : null;
      const scopedTargetRevenue =
        Array.isArray(scopedTarget?.product_targets) &&
        scopedTarget.product_targets.length > 0
          ? scopedTarget.product_targets.reduce(
              (sum: number, product: any) =>
                sum +
                Number(product.target || 0) * Number(product.price || 0),
              0,
            )
          : Number(scopedTarget?.target_revenue || 0);

      return {
        ...row,
        id: row.id,
        promotion_id: resolvedPromotionId,
        promotionId: resolvedPromotionId,
        userId,
        userName: resolvedUserName,
        storeCode: resolvedStoreCode,
        storeName: resolvedStoreName,
        account: resolvedStoreAccount,
        reportDate: row.report_date ?? row.reportDate ?? "",
        traffic: Number(row.traffic_count ?? row.traffic ?? 0),
        approach: Number(row.approach_count ?? row.approach ?? 0),
        closedSales: Number(row.closed_sales_count ?? row.closedSales ?? 0),
        competitorPrices,
        compCellox: competitorPrices.cellox_satin_4,
        compKleenex: competitorPrices.kleenex_silky_4,
        compPaseo: competitorPrices.scott_safesoft_4,
        targetPacks: Number(
          (scopedTarget
            ? getStoreTargetPacks(scopedTarget)
            : hasLegacyStoreTarget
              ? targetLookup.get(storeTargetKey)
              : undefined) ??
            promotionTarget?.packs ??
            row.target_packs ??
            row.target ??
            0,
        ),
        feedback: row.feedback_store ?? row.feedback ?? "",
        targetRevenue: scopedTarget
          ? scopedTargetRevenue
          : hasLegacyStoreTarget
            ? (targetRevenueLookup.get(storeTargetKey) ?? 0)
            : (promotionTarget?.revenue ?? 0),
        targetPromotionName:
          scopedTarget?.promotion_name ||
          targetPromotionLookup.get(storeTargetKey) ||
          promotionTarget?.name ||
          "",
        competitorPromo: row.competitor_promotion ?? row.competitorPromo ?? "",
        remark: row.remark ?? row.remark_store ?? row.remarkStore ?? "",
        activityPhotos: mergedPhotos,
        products: productsWithTargetCredit,
        pg_daily_report_products: productsWithTargetCredit,
      };
    });

    return { success: true, data: normalized, promotions: promotionList };
  } catch (error: any) {
    console.error("Error fetching full customer activity report:", error);
    return {
      success: false,
      data: [],
      message: error.message || "Unknown error",
    };
  }
}
