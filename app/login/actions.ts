"use server";

import { cookies } from "next/headers";
import { createClient } from "@supabase/supabase-js";
import { createUserSessionToken } from "@/utils/session-token";
import {
  credentialStamp,
  hashPassword,
  verifyPassword,
} from "@/utils/password";
import {
  requireUserOrAdminSession,
  userSessionCookie,
  userSessionMaxAge,
  getUserSession,
} from "@/utils/auth";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseServiceKey) {
  throw new Error("กรุณาตั้งค่า Supabase Environment Variables ใน .env.local");
}

const supabase = createClient(supabaseUrl, supabaseServiceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});
const ADMIN_IDENTIFIERS = new Set(["FMBD03", "ADMIN", "ADMIN_NIWAT"]);

// --- 1. ฟังก์ชันจัดเก็บรูปถ่ายเข้า Bucket และดึง Public URL มาตรฐาน ---
async function uploadPhoto(
  userId: number,
  type: "checkin" | "checkout",
  base64Image: string,
) {
  try {
    // แปลง base64 กลับเป็น Buffer เพื่อเตรียมอัปโหลดขึ้น Storage
    const buffer = Buffer.from(
      base64Image.replace(/^data:image\/\w+;base64,/, ""),
      "base64",
    );

    // ตั้งชื่อไฟล์ระบุตัวตนพนักงานและเวลา: userId_ประเภท_timestamp.jpg
    const fileName = `${userId}_${type}_${Date.now()}.jpg`;

    // 1. อัปโหลดไฟล์ดิบเข้าสู่ Supabase Storage
    const { error } = await supabase.storage
      .from("pg-attendance-photos")
      .upload(fileName, buffer, {
        contentType: "image/jpeg",
        upsert: true,
      });

    if (error) throw error;

    // 2. ใช้คำสั่งมาตรฐานของ Supabase ดึง Public URL ของไฟล์นั้นออกมา
    const { data } = supabase.storage
      .from("pg-attendance-photos")
      .getPublicUrl(fileName);

    // ส่งค่า URL ข้อความธรรมดา (เช่น https://.../image.jpg) กลับไปบันทึกในตารางฐานข้อมูล
    return data.publicUrl;
  } catch (error) {
    console.error("Storage upload error:", error);
    throw new Error("ไม่สามารถอัปโหลดรูปภาพได้");
  }
}

// --- 2. ฟังก์ชันตรวจสอบว่าวันนี้เคยลงเวลาไปแล้วหรือยัง ---
export async function checkTodayAttendance(userId: number) {
  await requireUserOrAdminSession(userId);
  try {
    const now = new Date();
    const ictDate = new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Bangkok",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(now); // MM/DD/YYYY

    const [month, day, year] = ictDate.split("/");
    const startOfToday = `${year}-${month}-${day}T00:00:00+07:00`;
    const endOfToday = `${year}-${month}-${day}T23:59:59+07:00`;

    const { data, error } = await supabase
      .from("pg_attendance_logs")
      .select("*")
      .eq("user_id", userId)
      .gte("check_in_at", startOfToday)
      .lte("check_in_at", endOfToday)
      .order("check_in_at", { ascending: false });

    if (error) throw error;

    const logs = data || [];
    // ให้ความสำคัญกับร้านที่ยังไม่ Check-out ก่อน
    const log = logs.find((item) => !item.check_out_at) || logs[0] || null;

    return { success: true, log, logs };
  } catch (error) {
    console.error("Check attendance error:", error);
    return { success: false, log: null, logs: [] as any[] };
  }
}

// --- 3. ฟังก์ชันบันทึก Check-in เข้าฐานข้อมูล ---
export async function saveCheckInAction({
  userId,
  storeCode,
  storeName,
  latitude,
  longitude,
  base64Image,
}: {
  userId: number;
  storeCode: string;
  storeName: string;
  latitude: number;
  longitude: number;
  base64Image: string;
}) {
  const session = await requireUserOrAdminSession(userId);
  try {
    let verifiedStoreName = storeName;
    if (session.role !== "admin") {
      const assigned = await getStoresByUsername(session.username || "");
      const store = assigned.stores.find(
        (item) => item.store_code === storeCode,
      );
      if (!assigned.success || !store)
        throw new Error("ไม่มีสิทธิ์ลงเวลาในร้านที่เลือก");
      verifiedStoreName = store.store_name || storeCode;
    }
    const today = await checkTodayAttendance(userId);
    if (!today.success) throw new Error("ตรวจสอบสถานะการลงเวลาไม่สำเร็จ");
    const todayLogs = today.logs || [];
    const openLog = todayLogs.find((item) => !item.check_out_at);
    if (openLog) {
      throw new Error(
        `ยังไม่ได้ Check-out จากร้าน ${openLog.store_name} กรุณาส่งรายงานและ Check-out ก่อน`,
      );
    }
    if (todayLogs.some((item) => item.store_code === storeCode)) {
      throw new Error("วันนี้ได้ Check-in ร้านนี้ไปแล้ว");
    }

    const imageUrl = await uploadPhoto(userId, "checkin", base64Image);

    const { data, error } = await supabase
      .from("pg_attendance_logs")
      .insert({
        user_id: userId,
        store_code: storeCode,
        store_name: verifiedStoreName,
        check_in_latitude: latitude,
        check_in_longitude: longitude,
        check_in_image_url: imageUrl,
      })
      .select()
      .single();

    if (error) throw error;

    return { success: true, log: data };
  } catch (error: any) {
    console.error("Save Checkin Error:", error);
    return {
      success: false,
      message: error.message || "เกิดข้อผิดพลาดในการบันทึก Check-in",
    };
  }
}

// --- 4. ฟังก์ชันบันทึก Check-out เข้าฐานข้อมูล ---
export async function saveCheckOutAction({
  logId,
  userId,
  latitude,
  longitude,
  base64Image,
}: {
  logId: number;
  userId: number;
  latitude: number;
  longitude: number;
  base64Image: string;
}) {
  await requireUserOrAdminSession(userId);
  try {
    const { data: existingLog, error: logError } = await supabase
      .from("pg_attendance_logs")
      .select("id, user_id, store_code, check_in_at, check_out_at")
      .eq("id", logId)
      .eq("user_id", userId)
      .maybeSingle();
    if (logError) throw logError;
    if (!existingLog) throw new Error("ไม่พบข้อมูลการ Check-in");
    if (existingLog.check_out_at) throw new Error("Check-out ไปแล้ว");

    // ต้องส่ง Daily Report ของร้านนี้ก่อนจึงจะ Check-out ได้
    const reportDate = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Bangkok",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date(existingLog.check_in_at));
    const { data: report, error: reportError } = await supabase
      .from("pg_daily_activity_reports")
      .select("id")
      .eq("user_id", userId)
      .eq("store_code", existingLog.store_code)
      .eq("report_date", reportDate)
      .limit(1)
      .maybeSingle();
    if (reportError) throw reportError;
    if (!report) {
      throw new Error(
        "กรุณาส่ง Daily Report ของร้านนี้ให้เสร็จก่อน จึงจะ Check-out ได้",
      );
    }

    const imageUrl = await uploadPhoto(userId, "checkout", base64Image);

    const { data, error } = await supabase
      .from("pg_attendance_logs")
      .update({
        check_out_at: new Date().toISOString(),
        check_out_latitude: latitude,
        check_out_longitude: longitude,
        check_out_image_url: imageUrl,
      })
      .eq("id", logId)
      .eq("user_id", userId)
      .is("check_out_at", null)
      .select()
      .single();

    if (error) throw error;

    return { success: true, log: data };
  } catch (error: any) {
    console.error("Save Checkout Error:", error);
    return {
      success: false,
      message: error.message || "เกิดข้อผิดพลาดในการบันทึก Check-out",
    };
  }
}

// --- 5. ฟังก์ชันเข้าสู่ระบบ ตรวจสอบรายบุคคลประสิทธิภาพสูง ---
export async function handleLogin(
  usernameInput: string,
  passwordInput: string,
) {
  try {
    if (
      !process.env.APP_SESSION_SECRET ||
      process.env.APP_SESSION_SECRET.length < 32
    ) {
      console.error("APP_SESSION_SECRET must contain at least 32 characters");
      return {
        success: false,
        message: "ระบบยังตั้งค่าความปลอดภัยไม่ครบ กรุณาติดต่อผู้ดูแลระบบ",
      };
    }

    const cleanUsername = usernameInput.trim();
    const cleanPassword = passwordInput.trim();

    // คิวรีตรงไปยังฐานข้อมูลหาแถวที่ตรงกับ username เท่านั้น ไม่ดึงข้อมูลพนักงานคนอื่นออกมา
    const { data: user, error } = await supabase
      .from("user_profiles")
      .select(
        "id, username, employee_id, password_text, display_name, company_tag, area, is_active, image_url, role",
      )
      .eq("username", cleanUsername)
      .maybeSingle();

    if (error) {
      console.error("Supabase fetch error:", error);
      return {
        success: false,
        message: "เกิดข้อผิดพลาดทางเทคนิคในการเชื่อมต่อฐานข้อมูล",
      };
    }

    // ตรวจสอบว่ามีผู้ใช้งานในระบบ และมีสถานะ Active หรือไม่
    if (!user || (user.is_active !== true && user.is_active !== "true")) {
      return {
        success: false,
        message: "ไม่พบชื่อผู้ใช้งานนี้ในระบบ หรือบัญชีถูกระงับ",
      };
    }

    const storedPassword = String(user.password_text || "");
    const verification = await verifyPassword(cleanPassword, storedPassword);
    if (!verification.valid) {
      return {
        success: false,
        message: "รหัสผ่านไม่ถูกต้อง กรุณาลองใหม่อีกครั้ง",
      };
    }

    let activePassword = storedPassword;
    if (
      verification.needsUpgrade &&
      process.env.PASSWORD_HASH_UPGRADE_ENABLED === "true"
    ) {
      activePassword = await hashPassword(cleanPassword);
      const { data: updated, error: upgradeError } = await supabase
        .from("user_profiles")
        .update({ password_text: activePassword })
        .eq("id", user.id)
        .eq("password_text", storedPassword)
        .select("id")
        .maybeSingle();
      if (upgradeError || !updated) {
        throw new Error(
          "ไม่สามารถปรับปรุงความปลอดภัยของบัญชี กรุณาลองเข้าสู่ระบบใหม่",
        );
      }
    }

    const isDeveloper =
      String(user.role || "")
        .trim()
        .toLowerCase() === "dev";
    const isController =
      String(user.username || "")
        .trim()
        .toUpperCase() === "CONTROLLER";
    if (isDeveloper !== isController) {
      return {
        success: false,
        message:
          "สิทธิ์ Developer กำหนดให้บัญชี CONTROLLER เท่านั้น กรุณาติดต่อผู้ดูแลระบบ",
      };
    }

    const isAdmin = [user.username, user.employee_id, user.company_tag].some(
      (identifier) =>
        ADMIN_IDENTIFIERS.has(
          String(identifier || "")
            .trim()
            .toUpperCase(),
        ),
    );
    let role: "admin" | "staff" | "koe" | "dev" = isDeveloper
      ? "dev"
      : isAdmin
        ? "admin"
        : "staff";
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!isAdmin && !isDeveloper && serviceKey) {
      const privilegedClient = createClient(supabaseUrl, serviceKey, {
        auth: { autoRefreshToken: false, persistSession: false },
      });
      const { data: koeAccount, error: koeError } = await privilegedClient
        .from("koe_accounts")
        .select("user_id")
        .eq("user_id", user.id)
        .eq("is_active", true)
        .maybeSingle();
      if (
        koeError &&
        koeError.code !== "42P01" &&
        koeError.code !== "PGRST205"
      ) {
        throw koeError;
      }
      if (koeAccount) role = "koe";
    }
    const sessionToken = await createUserSessionToken({
      id: user.id,
      display_name: user.display_name || "",
      username: user.username || "",
      company_tag: user.company_tag || "",
      area: user.area || "",
      image_url: user.image_url || "",
      role,
      credential_stamp: credentialStamp(user.id, activePassword),
    });

    const cookieStore = await cookies();
    cookieStore.set(userSessionCookie, sessionToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: userSessionMaxAge,
      path: "/",
    });

    return {
      success: true,
      user: {
        display_name: user.display_name,
        company_tag: user.company_tag,
        role,
      },
    };
  } catch (error) {
    console.error("Unexpected login error:", error);
    return {
      success: false,
      message: "เกิดข้อผิดพลาดทางเทคนิคในระบบหลังบ้าน",
    };
  }
}

// --- 6. ฟังก์ชันออกจากระบบ ลบเซสชันคุกกี้ ---
export async function handleLogout() {
  try {
    const cookieStore = await cookies();
    cookieStore.delete(userSessionCookie);
    return { success: true };
  } catch (error) {
    console.error("Logout error:", error);
    return { success: false, message: "ไม่สามารถออกจากระบบได้" };
  }
}

// ดึงร้านค้าที่ผูกกับ username ของพนักงานผ่าน mer_code
export async function getStoresByUsername(username: string) {
  const session = await getUserSession();
  if (
    !session ||
    (session.role !== "admin" &&
      session.role !== "dev" &&
      session.username !== username)
  ) {
    throw new Error("กรุณาเข้าสู่ระบบด้วยบัญชีที่ได้รับอนุญาต");
  }
  const cleanUsername = username.trim();
  if (!cleanUsername) return { success: true, stores: [] };

  const { data, error } = await supabase
    .from("pg_stores")
    .select("store_code, store_name, img_store")
    .eq("mer_code", cleanUsername)
    .eq("is_active", true)
    .order("store_name", { ascending: true });

  if (error) {
    console.error("Error fetching stores:", error);
    return { success: false, stores: [] };
  }

  return { success: true, stores: data || [] };
}

export interface PgDailySalesReport {
  id: number;
  attendance_log_id: number;
  user_id: number;
  store_code: string;
  barcode: string;
  product_name: string;
  segment: string;
  quantity_sold: number;
  total_sales_amount: number;
  stock_on_hand: number;
  is_oos: boolean;
  report_date: string;
}

export interface PgCommissionRule {
  id: number;
  company_tag: string | null;
  segment: string | null;
  barcode: string | null;
  rule_type: "per_unit" | "percentage";
  rate: number;
  target_threshold: number;
  is_active: boolean;
}

export interface PgMonthlyPayroll {
  id: number;
  user_id: number;
  period_month: string; // รูปแบบ '2026-07'
  total_days_worked: number;
  total_allowance: number;
  total_sales_volume: number;
  total_sales_value: number;
  total_commission: number;
  base_salary: number;
  other_expenses: number;
  net_income: number;
  status: "pending" | "approved" | "paid";
  calculated_at: string;
  updated_at: string;
}

// เพิ่มเข้าไปในไฟล์ app/login/actions.ts เพื่อใช้คำนวณเงินระบบคอมมิชชัน

interface WeeklyCalculationParam {
  userId: number;
  startDate: string; // วันเริ่มต้นสัปดาห์ เช่น '2026-07-13' (วันจันทร์)
  endDate: string; // วันสิ้นสุดสัปดาห์ เช่น '2026-07-19' (วันอาทิตย์)
}

export async function calculateWeeklyPayrollAction({
  userId,
  startDate,
  endDate,
}: WeeklyCalculationParam) {
  await requireUserOrAdminSession(userId);
  try {
    // 1. นับจำนวนวันที่ลงเวลางานสมบูรณ์ในสัปดาห์นั้น (เพื่อคิดค่าจ้างรายวัน วันละ 700)
    const { count: daysWorked, error: attendError } = await supabase
      .from("pg_attendance_logs")
      .select("*", { count: "exact", head: true })
      .eq("user_id", userId)
      .not("check_out_at", "is", null)
      .gte("check_in_at", `${startDate}T00:00:00+07:00`)
      .lte("check_in_at", `${endDate}T23:59:59+07:00`);

    if (attendError) throw attendError;

    // 2. รวมยอดขายสินค้าทั้งหมด (นับเป็นเซ็ท) จากตาราง Daily Report ในสัปดาห์นั้น
    const { data: salesData, error: salesError } = await supabase
      .from("pg_daily_sales_reports")
      .select("report_date, quantity_sold, total_sales_amount")
      .eq("user_id", userId)
      .gte("report_date", startDate)
      .lte("report_date", endDate);

    if (salesError) throw salesError;

    // คำนวณยอดรวมชิ้นและยอดเงินดิบ
    const dailySales = new Map<string, number>();
    (salesData || []).forEach((item: any, index: number) => {
      const dateKey = String(item.report_date || `report-${index}`).split(
        "T",
      )[0];
      dailySales.set(
        dateKey,
        (dailySales.get(dateKey) || 0) + Number(item.quantity_sold || 0),
      );
    });
    const totalSetsSold = Array.from(dailySales.values()).reduce(
      (sum, dailyQuantity) => sum + dailyQuantity,
      0,
    );
    const totalSalesValue =
      salesData?.reduce(
        (sum, item) => sum + (Number(item.total_sales_amount) || 0),
        0,
      ) || 0;

    // 3. เริ่มคำนวณรายได้ตาม Logic ใบงานคอมมิชชัน
    const DAILY_WAGE_RATE = 700;
    const baseWageTotal = (daysWorked || 0) * DAILY_WAGE_RATE; // ค่าจ้างพื้นฐานรวม

    const commissionBonus = Array.from(dailySales.values()).reduce(
      (totalBonus, dailyQuantity) => {
        if (dailyQuantity >= 40) {
          return totalBonus + 200 + Math.floor((dailyQuantity - 40) / 10) * 100;
        }
        if (dailyQuantity >= 30) return totalBonus + 100;
        return totalBonus;
      },
      0,
    );

    const netWeeklyIncome = baseWageTotal + commissionBonus;

    return {
      success: true,
      summary: {
        daysWorked,
        baseWageTotal,
        totalSetsSold,
        totalSalesValue,
        commissionBonus,
        netWeeklyIncome,
      },
    };
  } catch (error: any) {
    console.error("Weekly Payroll Calculation Error:", error);
    return {
      success: false,
      message: error.message || "ไม่สามารถคำนวณค่าใช้จ่ายได้",
    };
  }
}
