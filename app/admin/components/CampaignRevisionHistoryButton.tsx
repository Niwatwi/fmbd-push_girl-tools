"use client";

import { useState } from "react";
import { getCampaignRevisionHistoryAction } from "@/app/admin/campaign-revisions/actions";
import type { CampaignRevisionEntity } from "@/app/admin/campaign-revisions/actions";

type Revision = {
  id: number;
  action: string;
  actor_name: string;
  changed_at: string;
  status: string;
  error_message: string | null;
  affected_report_count: number;
  before_data: unknown;
  after_data: unknown;
};

export default function CampaignRevisionHistoryButton({
  entityType,
  entityId,
}: {
  entityType: CampaignRevisionEntity;
  entityId: string | number;
}) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [revisions, setRevisions] = useState<Revision[]>([]);
  const [error, setError] = useState("");

  const showHistory = async () => {
    setOpen(true);
    setLoading(true);
    setError("");
    const result = await getCampaignRevisionHistoryAction(
      entityType,
      entityId,
    );
    if (!result.success) {
      setError(result.message || "โหลดประวัติไม่สำเร็จ");
      setRevisions([]);
    } else {
      setRevisions(result.revisions as Revision[]);
    }
    setLoading(false);
  };

  return (
    <>
      <button
        type="button"
        onClick={showHistory}
        className="text-slate-600 font-bold hover:underline"
      >
        ประวัติ
      </button>
      {open && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/60 p-4">
          <section
            role="dialog"
            aria-modal="true"
            aria-label="ประวัติการเปลี่ยนแปลง"
            className="max-h-[90vh] w-full max-w-3xl overflow-hidden rounded-xl bg-white shadow-2xl"
          >
            <header className="flex items-center justify-between border-b p-4">
              <div>
                <h2 className="font-black">ประวัติการเปลี่ยนแปลง</h2>
                <p className="text-xs text-slate-500">
                  {entityType} · {entityId}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-bold"
              >
                ปิด
              </button>
            </header>
            <div className="max-h-[calc(90vh-76px)] space-y-3 overflow-y-auto p-4">
              {loading ? (
                <p className="text-sm text-slate-500">กำลังโหลดประวัติ...</p>
              ) : error ? (
                <p role="alert" className="text-sm font-bold text-rose-700">
                  {error}
                </p>
              ) : revisions.length === 0 ? (
                <p className="text-sm text-slate-500">
                  ยังไม่มีประวัติการแก้ไข
                </p>
              ) : (
                revisions.map((revision) => (
                  <article
                    key={revision.id}
                    className="rounded-lg border border-slate-200 p-3"
                  >
                    <div className="flex flex-wrap justify-between gap-2 text-xs">
                      <strong>
                        {new Date(revision.changed_at).toLocaleString("th-TH")}
                        {" · "}
                        {revision.actor_name || "ไม่ทราบผู้แก้ไข"}
                      </strong>
                      <span className="font-bold text-emerald-700">
                        {revision.status} · มีรายงานที่เกี่ยวข้อง{" "}
                        {revision.affected_report_count} รายการ
                      </span>
                    </div>
                    {revision.error_message && (
                      <p className="mt-2 text-xs text-rose-700">
                        {revision.error_message}
                      </p>
                    )}
                    <div className="mt-3 grid gap-3 md:grid-cols-2">
                      <details>
                        <summary className="cursor-pointer text-xs font-bold">
                          ก่อนแก้ไข
                        </summary>
                        <pre className="mt-2 max-h-72 overflow-auto rounded bg-slate-50 p-2 text-[10px]">
                          {JSON.stringify(revision.before_data, null, 2)}
                        </pre>
                      </details>
                      <details>
                        <summary className="cursor-pointer text-xs font-bold">
                          หลังแก้ไข
                        </summary>
                        <pre className="mt-2 max-h-72 overflow-auto rounded bg-slate-50 p-2 text-[10px]">
                          {JSON.stringify(revision.after_data, null, 2)}
                        </pre>
                      </details>
                    </div>
                  </article>
                ))
              )}
            </div>
          </section>
        </div>
      )}
    </>
  );
}
