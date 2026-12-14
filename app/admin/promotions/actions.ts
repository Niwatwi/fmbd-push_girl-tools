"use server";

import { createClient } from "@/utils/supabase/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import {
  getUserSession,
  requireAdminSession,
  requireUserOrAdminSession,
} from "@/utils/auth";
import {
  matchesPromotionStaffGroup,
} from "@/utils/promotion-matching";
import {
  findApplicableTarget,
  matchesPromotionTarget,
} from "@/utils/target-scope";

// ----------------------------------------------------------------
// Interfaces & Types
// ----------------------------------------------------------------
export interface Product {
  id: number | string;
  code?: string;
  sku_code?: string;
  descriptions: string;
  barcode: string;
  company?: string;
  category?: string;
  company_type?: string;
}

export interface PromotionCommissionTier {
  achievement_percent: number;
  payout: number;
  min_credited_qty?: number;
}

export interface PromotionCommissionRules {
  mode: "TARGET_PERCENT";
  tiers: PromotionCommissionTier[];
  step: {
    start_qty?: number;
    step_qty?: number;
    start_percent?: number;
    step_percent?: number;
    payout: number;
  };
}

export interface PromotionItem {
  id?: number | string;
  product_code: string;
  product_name?: string;
  label?: string; // เพิ่ม label เพื่อรองรับหน้า daily-report
  barcode?: string;
  price: string;
  condition: string;
  item_scope?: "OUR" | "COMPETITOR";
  target_qty?: number | string;
  credit_factor?: number | string;
  products?: {
    descriptions?: string;
    barcode?: string;
    sku_code?: string;
    company?: string;
    company_type?: string;
    imageurl?: string;
    img_front?: string;
    img_back?: string;
  };
}

export interface PromotionConfig {
  id: number | string;
  commission_plan_id?: number | string | null;
  target_type: "ACCOUNT" | "COMPANY_TAG" | "STORE_CODE" | "EMPLOYEE" | "ALL";
  target_value: string;
  campaign_title: string;
  start_date?: string | null;
  end_date?: string | null;
  special_tier_text?: string;
  is_active: boolean;
  staff_group?: string;
  track_gift_inventory?: boolean;
  gift_items?: PromotionGiftItem[];
  calculation_period?: "DAILY" | "MONTHLY";
  commission_rules?: PromotionCommissionRules;
  items?: PromotionItem[];
}

export interface PromotionGiftItem {
  key: string;
  name: string;
  source_type: "STORE_PICKUP" | "COMPANY_SHIPMENT";
}

export interface SavePromotionPayload {
  id?: number;
  commission_plan_id?: number | null;
  target_type: "ACCOUNT" | "COMPANY_TAG" | "STORE_CODE" | "EMPLOYEE" | "ALL";
  target_value: string;
  campaign_title: string;
  start_date: string | null;
  end_date: string | null;
  special_tier_text?: string;
  is_active: boolean;
  staff_group: string;
  track_gift_inventory: boolean;
  gift_items: PromotionGiftItem[];
  calculation_period: "DAILY" | "MONTHLY";
  commission_rules: PromotionCommissionRules;
  items: Array<{
    product_code: string;
    price: string;
    condition: string;
    item_scope: "OUR" | "COMPETITOR";
    target_qty: number;
    credit_factor: number;
  }>;
}

// ----------------------------------------------------------------
// Server Actions
// ----------------------------------------------------------------
export async function getAllPromotionsAction() {
  await requireAdminSession();
  const supabase = await createClient();

  // ลองดึงแบบเชื่อมตาราง products
  const { data, error } = await supabase
    .from("promotions")
    .select("*, items:promotion_items(*, products(*))")
    .order("created_at", { ascending: false });

  if (error) {
    console.error(
      "Error fetching promotions with products join:",
      error.message,
    );

    // ถ้าดึงแบบจอยตารางไม่ผ่าน ให้ดึงแบบปกติสำรองไว้ก่อน
    const { data: fallbackData, error: fallbackError } = await supabase
      .from("promotions")
      .select("*, items:promotion_items(*)")
      .order("created_at", { ascending: false });

    if (fallbackError) {
      return { success: false, message: fallbackError.message, promotions: [] };
    }

    return { success: true, promotions: fallbackData || [] };
  }

  return { success: true, promotions: data || [] };
}

// ดึงโปรโมชันตามรหัสสาขา (storeCode) หรือกลุ่มห้าง (companyTag)
// app/admin/promotions/actions.ts

export async function getPromotionOptionsAction() {
  await requireAdminSession();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("promotions")
    .select(
      "id, campaign_title, target_type, target_value, special_tier_text, is_active, created_at",
    )
    .order("created_at", { ascending: false });

  if (error) {
    return { success: false, message: error.message, promotions: [] };
  }

  return {
    success: true,
    promotions: (data || []).map((promo: any) => ({
      ...promo,
      title: promo.campaign_title || promo.title || "โปรโมชั่น",
      name: promo.campaign_title || promo.title || "โปรโมชั่น",
    })),
  };
}

export async function getPromotionByStoreAction(
  storeCode?: string,
  companyTag?: string | string[],
  userId?: number,
  includeUpcoming = false,
) {
  const session = await getUserSession();
  if (!session) throw new Error("กรุณาเข้าสู่ระบบ");
  const isAdmin = session.role === "admin";
  if (!isAdmin && (!userId || session.id !== Number(userId))) {
    throw new Error("ไม่มีสิทธิ์เข้าดูโปรโมชั่นนี้");
  }
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceKey)
    throw new Error("ระบบยังไม่ได้ตั้งค่าฐานข้อมูลฝั่งเซิร์ฟเวอร์");
  const supabase = createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    serviceKey,
    { auth: { autoRefreshToken: false, persistSession: false } },
  );
  let authorizedStoreCode = String(storeCode || "").trim();
  const providedCompanyTags = Array.isArray(companyTag)
    ? companyTag
    : [companyTag];
  const authorizedTargetContext: {
    user_id: number | undefined;
    store_code: string;
    account?: unknown;
    company_tag?: unknown;
  } = {
    user_id: isAdmin ? userId : session.id,
    store_code: authorizedStoreCode,
    company_tag: providedCompanyTags.find(Boolean),
  };
  let authorizedStaffGroup = "";
  if (!isAdmin) {
    const today = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Bangkok",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
    const { data: attendance, error: attendanceError } = await supabase
      .from("pg_attendance_logs")
      .select("store_code")
      .eq("user_id", session.id)
      .eq("store_code", authorizedStoreCode)
      .gte("check_in_at", `${today}T00:00:00+07:00`)
      .lt(
        "check_in_at",
        `${new Date(Date.parse(`${today}T00:00:00Z`) + 86400000).toISOString().slice(0, 10)}T00:00:00+07:00`,
      )
      .limit(1)
      .maybeSingle();
    if (attendanceError || !attendance)
      throw new Error("ไม่มีสิทธิ์ดูโปรโมชั่นของร้านนี้");
    const { data: profile } = await supabase
      .from("user_profiles")
      .select("company_tag")
      .eq("id", session.id)
      .maybeSingle();
    authorizedStaffGroup = String(profile?.company_tag || "").toUpperCase();
  } else if (userId) {
    const { data: profile } = await supabase
      .from("user_profiles")
      .select("company_tag")
      .eq("id", Number(userId))
      .maybeSingle();
    authorizedStaffGroup = String(profile?.company_tag || "").toUpperCase();
  }

  if (authorizedStoreCode) {
    const { data: store, error: storeError } = await supabase
      .from("pg_stores")
      .select("account, company_tag")
      .eq("store_code", authorizedStoreCode)
      .limit(1)
      .maybeSingle();
    if (storeError) throw storeError;
    authorizedTargetContext.account = store?.account;
    authorizedTargetContext.company_tag = store?.company_tag;
  }

  const { data, error } = await supabase
    .from("promotions")
    .select("*, items:promotion_items(*, products(*))")
    .eq("is_active", true);

  if (error || !data) {
    return {
      success: false,
      message: error?.message || "Error fetching promotions",
      promotions: [],
      promotion: null,
    };
  }

  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Bangkok",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

  // กรองเฉพาะโปรโมชันที่ตรงกับสาขาหรือ Account ที่ผู้ใช้รับผิดชอบ
  const filteredPromotions = data.filter((promo) => {
    if (!matchesPromotionStaffGroup(promo, authorizedStaffGroup)) return false;
    if (
      !includeUpcoming &&
      promo.start_date &&
      String(promo.start_date).slice(0, 10) > today
    ) {
      return false;
    }
    if (promo.end_date && String(promo.end_date).slice(0, 10) < today) {
      return false;
    }
    return matchesPromotionTarget(promo, authorizedTargetContext);
  });

  const [employeeTargetsResult, storeTargetsResult, accountTargetsResult] =
    await Promise.all([
      authorizedTargetContext.user_id
        ? supabase
            .from("performance_targets")
            .select("*")
            .eq("scope_type", "EMPLOYEE")
            .eq("scope_value", String(authorizedTargetContext.user_id))
        : Promise.resolve({ data: [], error: null }),
      authorizedTargetContext.store_code
        ? supabase
            .from("performance_targets")
            .select("*")
            .eq("scope_type", "STORE_CODE")
            .eq("scope_value", authorizedTargetContext.store_code)
        : Promise.resolve({ data: [], error: null }),
      authorizedTargetContext.account || authorizedTargetContext.company_tag
        ? supabase
            .from("performance_targets")
            .select("*")
            .eq("scope_type", "ACCOUNT")
            .in(
              "scope_value",
              [
                authorizedTargetContext.account,
                authorizedTargetContext.company_tag,
              ]
                .filter(Boolean)
                .map((value) => String(value).trim().toLowerCase()),
            )
        : Promise.resolve({ data: [], error: null }),
    ]);
  for (const result of [
    employeeTargetsResult,
    storeTargetsResult,
    accountTargetsResult,
  ]) {
    if (result.error) throw result.error;
  }
  const scopedTargets = [
    ...(employeeTargetsResult.data || []),
    ...(storeTargetsResult.data || []),
    ...(accountTargetsResult.data || []),
  ];
  const { data: legacyStoreTarget, error: legacyStoreTargetError } = storeCode
    ? await supabase
        .from("store_targets")
        .select("promotion_id")
        .eq("store_code", storeCode)
        .maybeSingle()
    : { data: null, error: null };
  if (legacyStoreTargetError) throw legacyStoreTargetError;
  const targetedPromotionIds = new Set(
    data
      .filter((promotion) => {
        const target = findApplicableTarget(
          scopedTargets,
          authorizedTargetContext,
          promotion.id,
        );
        return (
          target &&
          String(target.promotion_id || "") === String(promotion.id)
        );
      })
      .map((promotion) => String(promotion.id)),
  );
  const targetPromotionId = String(legacyStoreTarget?.promotion_id || "");
  const sortedPromotions = [...filteredPromotions].sort((left, right) => {
    const leftIsTarget =
      targetedPromotionIds.has(String(left.id)) ||
      String(left.id) === targetPromotionId;
    const rightIsTarget =
      targetedPromotionIds.has(String(right.id)) ||
      String(right.id) === targetPromotionId;
    if (leftIsTarget !== rightIsTarget) return leftIsTarget ? -1 : 1;

    const startDateOrder = String(right.start_date || "").localeCompare(
      String(left.start_date || ""),
    );
    if (startDateOrder !== 0) return startDateOrder;

    return String(right.created_at || "").localeCompare(
      String(left.created_at || ""),
    );
  });

  return {
    success: true,
    promotions: sortedPromotions,
    promotion: sortedPromotions[0] || null,
  };
}

export async function getCurrentUserPromotionBriefAction() {
  const session = await getUserSession();
  if (!session) {
    return { success: false, message: "กรุณาเข้าสู่ระบบ", promotions: [] };
  }

  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceKey)
    return {
      success: false,
      message: "ระบบยังไม่ได้ตั้งค่าฐานข้อมูลฝั่งเซิร์ฟเวอร์",
      promotions: [],
    };
  const supabase = createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    serviceKey,
    {
      auth: { autoRefreshToken: false, persistSession: false },
    },
  );
  const dateInBangkok = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Bangkok",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const [month, day, year] = dateInBangkok.split("/");
  const startOfToday = `${year}-${month}-${day}T00:00:00+07:00`;
  const endOfToday = `${year}-${month}-${day}T23:59:59+07:00`;

  const [attendanceResult, profileResult] = await Promise.all([
    supabase
      .from("pg_attendance_logs")
      .select("store_code")
      .eq("user_id", session.id)
      .gte("check_in_at", startOfToday)
      .lte("check_in_at", endOfToday)
      .order("check_in_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("user_profiles")
      .select("username")
      .eq("id", session.id)
      .maybeSingle(),
  ]);

  const storeCode = String(attendanceResult.data?.store_code || "");
  const username = String(
    profileResult.data?.username || session.username || "",
  );
  const [assignedStoresResult, checkedInStoreResult] = await Promise.all([
    username
      ? supabase.from("pg_stores").select("account").eq("mer_code", username)
      : Promise.resolve({ data: [] }),
    storeCode
      ? supabase
          .from("pg_stores")
          .select("account")
          .eq("store_code", storeCode)
          .limit(1)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  const companyTags = new Set<string>();
  for (const store of assignedStoresResult.data || []) {
    const account = String(store.account || "").trim();
    if (account) companyTags.add(account);
  }
  const checkedInAccount = String(
    checkedInStoreResult.data?.account || "",
  ).trim();
  if (checkedInAccount) companyTags.add(checkedInAccount);

  if (!storeCode && session.role !== "admin") {
    return {
      success: true,
      promotions: [],
      promotion: null,
      storeCode: "",
      storeCompanyTag: "",
      companyTags: [...companyTags],
    };
  }

  const result = await getPromotionByStoreAction(
    storeCode,
    [...companyTags],
    session.id,
    true,
  );
  return {
    ...result,
    storeCode,
    storeCompanyTag: checkedInAccount,
    companyTags: [...companyTags],
  };
}

export async function savePromotionAction(payload: SavePromotionPayload) {
  await requireAdminSession();
  const supabase = await createClient();
  const targetType =
    payload.target_type === "COMPANY_TAG" ? "ACCOUNT" : payload.target_type;
  const targetValue = String(payload.target_value || "").trim();

  if (!["ALL", "ACCOUNT", "STORE_CODE", "EMPLOYEE"].includes(targetType)) {
    return { success: false, message: "ไม่รองรับขอบเขตโปรโมชั่นที่เลือก" };
  }
  if (targetType !== "ALL" && !targetValue) {
    return { success: false, message: "กรุณาเลือกขอบเขตโปรโมชั่นให้ครบถ้วน" };
  }
  if (payload.commission_plan_id) {
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!serviceKey) {
      return {
        success: false,
        message: "ระบบยังไม่ได้ตั้งค่าฐานข้อมูลฝั่งเซิร์ฟเวอร์",
      };
    }
    const adminDatabase = createSupabaseClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      serviceKey,
      { auth: { autoRefreshToken: false, persistSession: false } },
    );
    const { data: commissionPlan, error: commissionPlanError } =
      await adminDatabase
        .from("commission_plans")
        .select("id, staff_group")
        .eq("id", payload.commission_plan_id)
        .maybeSingle();
    if (commissionPlanError) {
      return { success: false, message: commissionPlanError.message };
    }
    if (!commissionPlan) {
      return { success: false, message: "ไม่พบแผนคอมมิชชั่นที่เลือก" };
    }
    const planStaffGroup = String(commissionPlan.staff_group || "ALL")
      .trim()
      .toUpperCase();
    const promotionStaffGroup = String(payload.staff_group || "ALL")
      .trim()
      .toUpperCase();
    if (
      planStaffGroup !== "ALL" &&
      promotionStaffGroup !== planStaffGroup
    ) {
      return {
        success: false,
        message: "กลุ่มพนักงานของโปรโมชั่นไม่ตรงกับแผนคอมมิชชั่น",
      };
    }
  }
  if (targetType === "STORE_CODE") {
    const { data: store, error } = await supabase
      .from("pg_stores")
      .select("store_code")
      .eq("store_code", targetValue)
      .eq("is_active", true)
      .maybeSingle();
    if (error) return { success: false, message: error.message };
    if (!store) return { success: false, message: "ไม่พบสาขาที่เปิดใช้งาน" };
  } else if (targetType === "ACCOUNT") {
    const [accountResult, companyTagResult] = await Promise.all([
      supabase
        .from("pg_stores")
        .select("id")
        .eq("account", targetValue)
        .eq("is_active", true)
        .limit(1)
        .maybeSingle(),
      supabase
        .from("pg_stores")
        .select("id")
        .eq("company_tag", targetValue)
        .eq("is_active", true)
        .limit(1)
        .maybeSingle(),
    ]);
    if (accountResult.error) {
      return { success: false, message: accountResult.error.message };
    }
    if (companyTagResult.error) {
      return { success: false, message: companyTagResult.error.message };
    }
    if (!accountResult.data && !companyTagResult.data) {
      return { success: false, message: "ไม่พบ Account ที่เปิดใช้งาน" };
    }
  } else if (targetType === "EMPLOYEE") {
    const { data: employee, error } = await supabase
      .from("user_profiles")
      .select("id, company_tag, is_active")
      .eq("id", targetValue)
      .maybeSingle();
    if (error) return { success: false, message: error.message };
    if (!employee?.is_active) {
      return { success: false, message: "ไม่พบพนักงานที่เปิดใช้งาน" };
    }
    if (!matchesPromotionStaffGroup(payload, employee.company_tag)) {
      return {
        success: false,
        message: "กลุ่มพนักงานของโปรโมชั่นไม่ตรงกับพนักงานที่เลือก",
      };
    }
  }

  const { id, items, ...promoData } = payload;
  promoData.target_type = targetType;
  promoData.target_value = targetType === "ALL" ? "" : targetValue;

  if (id) {
    const { error: updateError } = await supabase
      .from("promotions")
      .update(promoData)
      .eq("id", id);

    if (updateError) return { success: false, message: updateError.message };

    const { error: deleteItemsError } = await supabase
      .from("promotion_items")
      .delete()
      .eq("promotion_id", id);
    if (deleteItemsError) {
      return { success: false, message: deleteItemsError.message };
    }

    if (items.length > 0) {
      const itemsToInsert = items.map((item) => ({
        promotion_id: id,
        ...item,
      }));
      const { error: itemError } = await supabase
        .from("promotion_items")
        .insert(itemsToInsert);

      if (itemError) return { success: false, message: itemError.message };
    }
  } else {
    const { data: promo, error: promoError } = await supabase
      .from("promotions")
      .insert([promoData])
      .select()
      .single();

    if (promoError || !promo)
      return {
        success: false,
        message: promoError?.message || "Insert failed",
      };

    if (items.length > 0) {
      const itemsToInsert = items.map((item) => ({
        promotion_id: promo.id,
        ...item,
      }));
      const { error: itemError } = await supabase
        .from("promotion_items")
        .insert(itemsToInsert);

      if (itemError) return { success: false, message: itemError.message };
    }
  }

  return { success: true };
}

export async function deletePromotionAction(id: number | string) {
  await requireAdminSession();
  const supabase = await createClient();

  const { error: deleteItemsError } = await supabase
    .from("promotion_items")
    .delete()
    .eq("promotion_id", id);
  if (deleteItemsError) {
    return { success: false, message: deleteItemsError.message };
  }
  const { error } = await supabase.from("promotions").delete().eq("id", id);

  if (error) return { success: false, message: error.message };
  return { success: true };
}

export async function getStoresAction() {
  await requireAdminSession();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("pg_stores")
    .select("id, store_name, store_code, account, company_tag")
    .eq("is_active", true)
    .order("store_name");

  if (error) return { success: false, stores: [] };
  return { success: true, stores: data || [] };
}

export async function getCompaniesAction() {
  await requireAdminSession();
  const supabase = await createClient();
  const { data, error } = await supabase.from("products").select("company");

  if (error || !data) return { success: false, companies: [] };

  const uniqueCompanies = Array.from(
    new Set(
      data.map((item: { company: string }) => item.company).filter(Boolean),
    ),
  );
  return { success: true, companies: uniqueCompanies };
}

export async function getCategoriesAction(company: string) {
  await requireAdminSession();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("products")
    .select("category")
    .eq("company", company);

  if (error || !data) return { success: false, categories: [] };

  const uniqueCategories = Array.from(
    new Set(
      data.map((item: { category: string }) => item.category).filter(Boolean),
    ),
  );
  return { success: true, categories: uniqueCategories };
}

export async function getProductsByCompanyAndCategoryAction(
  company: string,
  category: string,
) {
  await requireAdminSession();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("products")
    .select("id, code, sku_code, descriptions, barcode, company_type")
    .eq("company", company)
    .eq("category", category);

  if (error) return { success: false, products: [] };
  return { success: true, products: data || [] };
}

export async function getProductByBarcodeForPromotionAction(barcode: string) {
  await requireAdminSession();
  const supabase = await createClient();
  const normalizedBarcode = String(barcode || "").trim();
  if (!normalizedBarcode) return { success: false, product: null };

  const { data, error } = await supabase
    .from("products")
    .select(
      "id, code, sku_code, descriptions, barcode, company, category, company_type",
    )
    .eq("barcode", normalizedBarcode)
    .eq("is_active", true)
    .limit(1)
    .maybeSingle();

  if (error || !data) {
    return {
      success: false,
      product: null,
      message: error?.message || "ไม่พบสินค้าใน catalog",
    };
  }
  return { success: true, product: data as Product };
}
