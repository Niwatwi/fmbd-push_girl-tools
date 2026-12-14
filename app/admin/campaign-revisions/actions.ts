"use server";

import { createClient } from "@supabase/supabase-js";
import { requireAdminSession } from "@/utils/auth";

export type CampaignRevisionEntity =
  | "PROMOTION"
  | "COMMISSION_PLAN"
  | "PERFORMANCE_TARGET";

function getDatabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    throw new Error("ระบบยังไม่ได้ตั้งค่าฐานข้อมูลฝั่งเซิร์ฟเวอร์");
  }
  return createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

export async function getCampaignRevisionHistoryAction(
  entityType: CampaignRevisionEntity,
  entityId: string | number,
) {
  await requireAdminSession();
  if (
    !["PROMOTION", "COMMISSION_PLAN", "PERFORMANCE_TARGET"].includes(
      entityType,
    )
  ) {
    return { success: false, message: "ไม่รองรับประวัติรายการนี้", revisions: [] };
  }

  const supabase = getDatabase();
  const { data, error } = await supabase
    .from("campaign_revision_audit")
    .select(
      "id, entity_type, entity_id, action, actor_name, changed_at, status, error_message, affected_report_count, before_data, after_data",
    )
    .eq("entity_type", entityType)
    .eq("entity_id", String(entityId))
    .order("changed_at", { ascending: false })
    .limit(50);

  if (error) {
    return { success: false, message: error.message, revisions: [] };
  }

  return { success: true, revisions: data || [] };
}
