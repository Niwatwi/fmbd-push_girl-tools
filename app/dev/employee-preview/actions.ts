"use server";

import { createClient } from "@supabase/supabase-js";
import { requireDeveloperSession } from "@/utils/auth";

export interface EmployeePreviewStore {
  store_code: string;
  store_name: string;
  account: string;
  company_tag: string;
  img_store: string | null;
  employee: {
    id: number;
    username: string;
    display_name: string;
    employee_id: string;
    company_tag: string;
    area: string;
    image_url: string;
    role: "staff" | "koe";
  };
}

function getDatabase() {
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceKey) {
    throw new Error("ระบบยังไม่ได้ตั้งค่าฐานข้อมูลฝั่งเซิร์ฟเวอร์");
  }
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

async function requireControllerPreviewAccess() {
  await requireDeveloperSession();
}

async function getPreviewStores() {
  const database = getDatabase();
  const { data: stores, error: storesError } = await database
    .from("pg_stores")
    .select("store_code, store_name, account, company_tag, img_store, mer_code")
    .eq("is_active", true)
    .order("account", { ascending: true })
    .order("store_name", { ascending: true });
  if (storesError) throw storesError;

  const usernames = Array.from(
    new Set(
      (stores || [])
        .map((store) => String(store.mer_code || "").trim())
        .filter(Boolean),
    ),
  );
  if (!usernames.length) return [];

  const { data: profiles, error: profilesError } = await database
    .from("user_profiles")
    .select(
      "id, username, employee_id, display_name, company_tag, area, image_url, is_active",
    )
    .in("username", usernames)
    .eq("is_active", true);
  if (profilesError) throw profilesError;

  const profilesByUsername = new Map(
    (profiles || []).map((profile) => [
      String(profile.username || "").trim().toUpperCase(),
      profile,
    ]),
  );
  const userIds = (profiles || []).map((profile) => profile.id);
  const { data: koeAccounts, error: koeError } = userIds.length
    ? await database
        .from("koe_accounts")
        .select("user_id")
        .in("user_id", userIds)
        .eq("is_active", true)
    : { data: [], error: null };
  if (
    koeError &&
    koeError.code !== "42P01" &&
    koeError.code !== "PGRST205"
  ) {
    throw koeError;
  }
  const koeUserIds = new Set((koeAccounts || []).map((account) => account.user_id));

  return (stores || []).flatMap((store) => {
    const username = String(store.mer_code || "").trim();
    const profile = profilesByUsername.get(username.toUpperCase());
    if (!profile) return [];

    const companyTag = String(profile.company_tag || "");
    return [
      {
        store_code: String(store.store_code),
        store_name: String(store.store_name || store.store_code),
        account: String(store.account || ""),
        company_tag: String(store.company_tag || ""),
        img_store: store.img_store || null,
        employee: {
          id: Number(profile.id),
          username: String(profile.username || ""),
          display_name: String(profile.display_name || ""),
          employee_id: String(profile.employee_id || ""),
          company_tag: companyTag,
          area: String(profile.area || ""),
          image_url: String(profile.image_url || ""),
          role:
            koeUserIds.has(profile.id) ||
            ["KOE", "KEY_ACCOUNT_OPERATION_EXECUTIVE"].includes(
              companyTag.trim().toUpperCase(),
            )
              ? "koe" as const
              : "staff" as const,
        },
      },
    ];
  });
}

export async function getEmployeePreviewOptionsAction() {
  try {
    await requireControllerPreviewAccess();
    const stores = await getPreviewStores();
    const accounts = Array.from(
      new Set(stores.map((store) => store.account).filter(Boolean)),
    ).sort((left, right) => left.localeCompare(right, "th"));
    return { success: true as const, accounts, stores };
  } catch (error) {
    console.error("Load employee preview options failed:", error);
    return {
      success: false as const,
      accounts: [] as string[],
      stores: [] as EmployeePreviewStore[],
      message:
        error instanceof Error
          ? error.message
          : "ไม่สามารถโหลดรายชื่อ Account และสาขาได้",
    };
  }
}

export async function getEmployeePreviewContextAction(storeCode: string) {
  try {
    await requireControllerPreviewAccess();
    const normalizedStoreCode = String(storeCode || "").trim();
    if (!normalizedStoreCode) throw new Error("กรุณาเลือกร้านค้า");
    const database = getDatabase();
    const { data: rawStore, error: storeError } = await database
      .from("pg_stores")
      .select("store_code, store_name, account, company_tag, img_store, mer_code")
      .eq("store_code", normalizedStoreCode)
      .eq("is_active", true)
      .maybeSingle();
    if (storeError) throw storeError;
    if (!rawStore) throw new Error("ไม่พบสาขาที่เปิดใช้งาน");

    const username = String(rawStore.mer_code || "").trim();
    if (!username) {
      throw new Error("สาขานี้ยังไม่มีพนักงานผูกบัญชีไว้สำหรับ Preview");
    }
    const { data: profile, error: profileError } = await database
      .from("user_profiles")
      .select(
        "id, username, employee_id, display_name, company_tag, area, image_url, is_active",
      )
      .eq("username", username)
      .eq("is_active", true)
      .maybeSingle();
    if (profileError) throw profileError;
    if (!profile) {
      throw new Error("ไม่พบผู้ใช้งานที่ผูกกับสาขานี้");
    }

    const { data: koeAccount, error: koeError } = await database
      .from("koe_accounts")
      .select("user_id")
      .eq("user_id", profile.id)
      .eq("is_active", true)
      .maybeSingle();
    if (
      koeError &&
      koeError.code !== "42P01" &&
      koeError.code !== "PGRST205"
    ) {
      throw koeError;
    }
    const companyTag = String(profile.company_tag || "");
    return {
      success: true as const,
      store: {
        store_code: String(rawStore.store_code),
        store_name: String(rawStore.store_name || rawStore.store_code),
        account: String(rawStore.account || ""),
        company_tag: String(rawStore.company_tag || ""),
        img_store: rawStore.img_store || null,
        employee: {
          id: Number(profile.id),
          username: String(profile.username || ""),
          display_name: String(profile.display_name || ""),
          employee_id: String(profile.employee_id || ""),
          company_tag: companyTag,
          area: String(profile.area || ""),
          image_url: String(profile.image_url || ""),
          role:
            koeAccount ||
            ["KOE", "KEY_ACCOUNT_OPERATION_EXECUTIVE"].includes(
              companyTag.trim().toUpperCase(),
            )
              ? ("koe" as const)
              : ("staff" as const),
        },
      },
    };
  } catch (error) {
    return {
      success: false as const,
      message:
        error instanceof Error
          ? error.message
          : "ไม่สามารถโหลดข้อมูล Preview ได้",
    };
  }
}
