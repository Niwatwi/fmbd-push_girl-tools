"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Swal from "sweetalert2";
import { ArrowLeft, Plus, Save, Wallet } from "lucide-react";
import {
  CommissionPlan,
  CommissionPlanRules,
  getCommissionPlansAction,
  saveCommissionPlanAction,
} from "./actions";
import CampaignRevisionHistoryButton from "@/app/admin/components/CampaignRevisionHistoryButton";

const DEFAULT_RULES: CommissionPlanRules = {
  mode: "TARGET_PERCENT",
  tiers: [
    { min_credited_qty: 624, achievement_percent: 80, payout: 6400 },
    { min_credited_qty: 702, achievement_percent: 90, payout: 7200 },
    { min_credited_qty: 780, achievement_percent: 100, payout: 8000 },
  ],
  step: {
    start_qty: 780,
    step_qty: 1,
    start_percent: 100,
    step_percent: 1,
    payout: 10,
  },
};

const EMPTY_FORM = {
  name: "",
  staff_group: "BA" as "ALL" | "BA" | "PG",
  target_qty: 780,
  commission_rules: DEFAULT_RULES,
};

export default function CommissionPlansAdminPage() {
  const [plans, setPlans] = useState<CommissionPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);

  useEffect(() => {
    void fetchPlans();
  }, []);

  const fetchPlans = async () => {
    setLoading(true);
    const result = await getCommissionPlansAction();
    if (result.success) {
      setPlans(result.plans);
    } else {
      Swal.fire("โหลดแผนไม่สำเร็จ", result.message, "error");
    }
    setLoading(false);
  };

  const resetForm = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
  };

  const editPlan = (plan: CommissionPlan) => {
    setEditingId(plan.id);
    setForm({
      name: plan.name,
      staff_group: plan.staff_group,
      target_qty: Number(plan.target_qty),
      commission_rules: plan.commission_rules,
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const savePlan = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    const result = await saveCommissionPlanAction({
      ...form,
      id: editingId || undefined,
    });
    setSaving(false);
    if (!result.success) {
      Swal.fire("บันทึกไม่สำเร็จ", result.message, "error");
      return;
    }
    await fetchPlans();
    resetForm();
    Swal.fire({
      title: "บันทึกแผนแล้ว",
      icon: "success",
      timer: 1200,
      showConfirmButton: false,
    });
  };

  const updateTier = (
    index: number,
    key: "min_credited_qty" | "achievement_percent" | "payout",
    value: string,
  ) => {
    setForm((current) => ({
      ...current,
      commission_rules: {
        ...current.commission_rules,
        tiers: current.commission_rules.tiers.map((tier, tierIndex) =>
          tierIndex === index
            ? {
                ...tier,
                [key]: value === "" ? 0 : Number(value),
              }
            : tier,
        ),
      },
    }));
  };

  return (
    <main className="min-h-screen bg-slate-100 px-4 py-6 text-slate-800 sm:px-6">
      <div className="mx-auto max-w-5xl space-y-5">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-emerald-700 p-3 text-white">
              <Wallet size={22} />
            </div>
            <div>
              <h1 className="text-xl font-black">แผนคอมมิชชั่นรวม</h1>
              <p className="text-xs text-slate-600">
                รวมยอดขายจากหลายโปรโมชั่น/Account เป็น Target เดียวต่อพนักงาน
              </p>
            </div>
          </div>
          <Link
            href="/admin/promotions"
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold hover:bg-slate-50"
          >
            <ArrowLeft size={15} />
            กลับไปหน้าโปรโมชั่น
          </Link>
        </header>

        <form
          onSubmit={savePlan}
          className="space-y-4 rounded-xl border border-emerald-200 bg-white p-5 shadow-sm"
        >
          <div>
            <h2 className="text-base font-black">
              {editingId ? "แก้ไขแผนคอมมิชชั่น" : "สร้างแผนคอมมิชชั่น"}
            </h2>
            <p className="mt-1 text-xs leading-5 text-slate-600">
              ตั้ง Target รายเดือนครั้งเดียวต่อพนักงาน ไม่ต้องคูณจำนวน Account
              หรือสาขาที่ดูแล โปรโมชั่นแต่ละ Account จะเชื่อมแผนเดียวกันได้
              และใช้หน่วยนับ/credit factor ให้ตรงกันในแต่ละสินค้า
            </p>
            {editingId && (
              <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 p-2 text-xs font-bold text-amber-900">
                การแก้แผนจะมีผลย้อนหลังกับรายงานของรอบเดือนที่ผูกแผนนี้
                และบันทึกค่าเดิมไว้ในประวัติ
              </p>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <label className="text-xs font-bold text-slate-700">
              ชื่อแผน
              <input
                required
                maxLength={100}
                value={form.name}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    name: event.target.value,
                  }))
                }
                placeholder="เช่น BA Monthly Standard"
                className="mt-1 w-full rounded-lg border border-slate-300 p-2.5"
              />
            </label>
            <label className="text-xs font-bold text-slate-700">
              กลุ่มพนักงาน
              <select
                value={form.staff_group}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    staff_group: event.target.value as "ALL" | "BA" | "PG",
                  }))
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2.5"
              >
                <option value="BA">BA</option>
                <option value="PG">PG</option>
                <option value="ALL">ทุกกลุ่ม</option>
              </select>
            </label>
            <label className="text-xs font-bold text-slate-700">
              Target รวมต่อเดือน (หน่วยนับ)
              <input
                required
                type="number"
                min="0.001"
                step="0.001"
                value={form.target_qty}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    target_qty: Number(event.target.value),
                  }))
                }
                className="mt-1 w-full rounded-lg border border-slate-300 p-2.5"
              />
            </label>
          </div>

          <section className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-black">ขั้นคอมมิชชั่น</h3>
                <p className="text-[11px] text-slate-600">
                  ยอดขายจะรวมสินค้า OUR จากทุกรายงานที่ผูกกับแผนนี้
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setForm((current) => ({
                    ...current,
                    commission_rules: {
                      ...current.commission_rules,
                      tiers: [
                        ...current.commission_rules.tiers,
                        {
                          min_credited_qty: 0,
                          achievement_percent: 0,
                          payout: 0,
                        },
                      ],
                    },
                  }))
                }
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white px-3 py-2 text-xs font-bold text-emerald-800"
              >
                <Plus size={14} /> เพิ่มขั้น
              </button>
            </div>

            {form.commission_rules.tiers.map((tier, index) => (
              <div
                key={index}
                className="grid grid-cols-2 gap-2 rounded-lg bg-white p-3 sm:grid-cols-[1fr_1fr_1fr_auto]"
              >
                <label className="text-[11px] font-bold text-slate-600">
                  หน่วยขั้นต่ำ
                  <input
                    type="number"
                    min="0"
                    step="0.001"
                    value={tier.min_credited_qty ?? ""}
                    onChange={(event) =>
                      updateTier(index, "min_credited_qty", event.target.value)
                    }
                    className="mt-1 w-full rounded border border-slate-300 p-2"
                  />
                </label>
                <label className="text-[11px] font-bold text-slate-600">
                  Achievement (%)
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={tier.achievement_percent}
                    onChange={(event) =>
                      updateTier(
                        index,
                        "achievement_percent",
                        event.target.value,
                      )
                    }
                    className="mt-1 w-full rounded border border-slate-300 p-2"
                  />
                </label>
                <label className="text-[11px] font-bold text-slate-600">
                  คอมมิชชั่น (บาท)
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={tier.payout}
                    onChange={(event) =>
                      updateTier(index, "payout", event.target.value)
                    }
                    className="mt-1 w-full rounded border border-slate-300 p-2"
                  />
                </label>
                <button
                  type="button"
                  disabled={form.commission_rules.tiers.length <= 1}
                  onClick={() =>
                    setForm((current) => ({
                      ...current,
                      commission_rules: {
                        ...current.commission_rules,
                        tiers: current.commission_rules.tiers.filter(
                          (_, tierIndex) => tierIndex !== index,
                        ),
                      },
                    }))
                  }
                  className="col-span-2 self-end rounded px-3 py-2 text-xs font-bold text-rose-700 disabled:opacity-40 sm:col-span-1"
                >
                  ลบขั้น
                </button>
              </div>
            ))}

            <div className="grid gap-2 sm:grid-cols-3">
              <label className="text-[11px] font-bold text-slate-600">
                เริ่มโบนัสเมื่อขายได้
                <input
                  type="number"
                  min="0"
                  step="0.001"
                  value={form.commission_rules.step.start_qty ?? ""}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      commission_rules: {
                        ...current.commission_rules,
                        step: {
                          ...current.commission_rules.step,
                          start_qty: Number(event.target.value),
                        },
                      },
                    }))
                  }
                  className="mt-1 w-full rounded border border-slate-300 bg-white p-2"
                />
              </label>
              <label className="text-[11px] font-bold text-slate-600">
                เพิ่มทุกจำนวน
                <input
                  type="number"
                  min="0.001"
                  step="0.001"
                  value={form.commission_rules.step.step_qty ?? ""}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      commission_rules: {
                        ...current.commission_rules,
                        step: {
                          ...current.commission_rules.step,
                          step_qty: Number(event.target.value),
                        },
                      },
                    }))
                  }
                  className="mt-1 w-full rounded border border-slate-300 bg-white p-2"
                />
              </label>
              <label className="text-[11px] font-bold text-slate-600">
                โบนัสต่อขั้น (บาท)
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.commission_rules.step.payout}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      commission_rules: {
                        ...current.commission_rules,
                        step: {
                          ...current.commission_rules.step,
                          payout: Number(event.target.value),
                        },
                      },
                    }))
                  }
                  className="mt-1 w-full rounded border border-slate-300 bg-white p-2"
                />
              </label>
            </div>
          </section>

          <div className="flex justify-end gap-2">
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="rounded-lg bg-slate-200 px-4 py-2 text-xs font-bold"
              >
                ยกเลิก
              </button>
            )}
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-bold text-white disabled:opacity-60"
            >
              <Save size={15} />
              {saving ? "กำลังบันทึก..." : "บันทึกแผน"}
            </button>
          </div>
        </form>

        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-200 px-5 py-4">
            <h2 className="font-black">แผนที่ตั้งค่าไว้</h2>
          </div>
          {loading ? (
            <p className="p-5 text-sm text-slate-500">กำลังโหลด...</p>
          ) : plans.length === 0 ? (
            <p className="p-5 text-sm text-slate-500">
              ยังไม่มีแผนคอมมิชชั่น สร้างแผนแล้วเลือกผูกกับโปรโมชั่นแต่ละ Account
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {plans.map((plan) => (
                <div
                  key={plan.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-4"
                >
                  <div>
                    <p className="font-bold">{plan.name}</p>
                    <p className="mt-1 text-xs text-slate-600">
                      {plan.staff_group} · Target{" "}
                      {Number(plan.target_qty).toLocaleString()} หน่วย/เดือน ·{" "}
                      {plan.commission_rules.tiers.length} ขั้น
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <CampaignRevisionHistoryButton
                      entityType="COMMISSION_PLAN"
                      entityId={plan.id}
                    />
                    <button
                      type="button"
                      onClick={() => editPlan(plan)}
                      className="rounded-lg border border-blue-200 px-3 py-2 text-xs font-bold text-blue-700 hover:bg-blue-50"
                    >
                      แก้ไขแผน
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
