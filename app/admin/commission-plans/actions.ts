"use server";

import { createClient } from "@supabase/supabase-js";
import { requireAdminSession } from "@/utils/auth";

export interface CommissionPlanTier {
  achievement_percent: number;
  payout: number;
  min_credited_qty?: number;
}

export interface CommissionPlanRules {
  mode: "TARGET_PERCENT";
  tiers: CommissionPlanTier[];
  step: {
    start_qty?: number;
    step_qty?: number;
    start_percent?: number;
    step_percent?: number;
    payout: number;
  };
}

export interface CommissionPlan {
  id: number;
  name: string;
  staff_group: "ALL" | "BA" | "PG";
  target_qty: number;
  commission_rules: CommissionPlanRules;
  created_at?: string;
  updated_at?: string;
}

export interface SaveCommissionPlanPayload {
  id?: number;
  name: string;
  staff_group: "ALL" | "BA" | "PG";
  target_qty: number;
  commission_rules: CommissionPlanRules;
}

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

function validateCommissionPlan(payload: SaveCommissionPlanPayload) {
  if (!payload.name.trim()) return "กรุณาระบุชื่อแผนคอมมิชชั่น";
  if (!["ALL", "BA", "PG"].includes(payload.staff_group)) {
    return "ไม่รองรับกลุ่มพนักงานที่เลือก";
  }
  if (!Number.isFinite(payload.target_qty) || payload.target_qty <= 0) {
    return "Target ของแผนต้องมากกว่า 0";
  }
  if (!Array.isArray(payload.commission_rules?.tiers)) {
    return "รูปแบบขั้นคอมมิชชั่นไม่ถูกต้อง";
  }
  if (
    payload.commission_rules.tiers.length === 0 ||
    payload.commission_rules.tiers.some(
      (tier) =>
        !Number.isFinite(Number(tier.achievement_percent)) ||
        !Number.isFinite(Number(tier.payout)) ||
        Number(tier.payout) < 0 ||
        (tier.min_credited_qty !== undefined &&
          (!Number.isFinite(Number(tier.min_credited_qty)) ||
            Number(tier.min_credited_qty) < 0)),
    )
  ) {
    return "กรุณาตรวจสอบจำนวนขั้นต่ำ เปอร์เซ็นต์ และยอดจ่ายของแต่ละขั้น";
  }
  const step = payload.commission_rules.step;
  if (
    !step ||
    !Number.isFinite(Number(step.start_qty ?? step.start_percent ?? 0)) ||
    !Number.isFinite(Number(step.step_qty ?? step.step_percent ?? 0)) ||
    !Number.isFinite(Number(step.payout)) ||
    Number(step.start_qty ?? step.start_percent ?? 0) < 0 ||
    Number(step.step_qty ?? step.step_percent ?? 0) <= 0 ||
    Number(step.payout) < 0
  ) {
    return "กรุณาตรวจสอบค่าเริ่มต้น จำนวนต่อขั้น และยอดโบนัสต่อขั้น";
  }
  return "";
}

export async function getCommissionPlansAction() {
  await requireAdminSession();
  const supabase = getDatabase();
  const { data, error } = await supabase
    .from("commission_plans")
    .select("*")
    .order("name", { ascending: true });

  if (error) {
    console.error("Get commission plans error:", error.message);
    return { success: false, message: error.message, plans: [] };
  }
  return { success: true, plans: (data || []) as CommissionPlan[] };
}

export async function saveCommissionPlanAction(
  payload: SaveCommissionPlanPayload,
) {
  const actor = await requireAdminSession();
  const validationError = validateCommissionPlan(payload);
  if (validationError) return { success: false, message: validationError };

  const supabase = getDatabase();
  const planData = {
    name: payload.name.trim(),
    staff_group: payload.staff_group,
    target_qty: payload.target_qty,
    commission_rules: payload.commission_rules,
    updated_at: new Date().toISOString(),
  };

  if (payload.id) {
    const { error } = await supabase.rpc(
      "update_commission_plan_with_revision",
      {
        p_plan_id: payload.id,
        p_plan: planData,
        p_actor_user_id: actor.id,
        p_actor_name: actor.username,
      },
    );
    if (error) {
      console.error("Save commission plan error:", error.message);
      return { success: false, message: error.message };
    }

    const { data, error: fetchError } = await supabase
      .from("commission_plans")
      .select("*")
      .eq("id", payload.id)
      .single();
    if (fetchError) {
      console.error("Fetch updated commission plan error:", fetchError.message);
      return { success: false, message: fetchError.message };
    }
    return { success: true, plan: data as CommissionPlan };
  }

  const result = await supabase
    .from("commission_plans")
    .insert(planData)
    .select("*")
    .single();

  if (result.error) {
    console.error("Save commission plan error:", result.error.message);
    return { success: false, message: result.error.message };
  }
  if (!result.data) {
    return { success: false, message: "สร้างแผนคอมมิชชั่นไม่สำเร็จ" };
  }

  return { success: true, plan: result.data as CommissionPlan };
}
