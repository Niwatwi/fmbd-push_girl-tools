"use server";

import React, { Suspense } from "react";
import { redirect } from "next/navigation";
import DashboardClient from "./PerformanceDashboard";
import LegacyDashboardClient from "./DashboardClient";
import { getUserSession } from "@/utils/auth";
import { getEmployeePreviewContextAction } from "@/app/dev/employee-preview/actions";

// 🌟 ตัวจัดการฝั่ง Server: รองรับการอ่าน Query Parameters จาก URL หลังบ้าน
interface PageProps {
  searchParams: Promise<{
    userId?: string;
    view?: string;
    store?: string;
    preview?: string;
    storeCode?: string;
  }>;
}

// ฟังก์ชันแปลงเวลา ISO UTC เป็นเวลาไทย (Asia/Bangkok)
const formatThaiDateTime = (dateString: string | null | undefined) => {
  if (!dateString) return "-";

  const date = new Date(dateString);
  if (isNaN(date.getTime())) return "-";

  // กำหนดรูปแบบเป็น DD/MM/YYYY HH:mm:ss (เวลาไทย)
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Bangkok",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  })
    .format(date)
    .replace(",", "");
};

export default async function DashboardPage({ searchParams }: PageProps) {
  const resolvedParams = await searchParams;
  const session = await getUserSession();
  if (!session) redirect("/login");
  if (session.role === "koe" && !resolvedParams.userId) redirect("/koe");
  let userId = session.id;
  let storeCode = resolvedParams.store || "";
  if (resolvedParams.preview === "1") {
    const preview = await getEmployeePreviewContextAction(
      resolvedParams.storeCode || "",
    );
    if (!preview.success) redirect("/dev/employee-preview");
    userId = preview.store.employee.id;
    storeCode = preview.store.store_code;
  } else {
    const requestedUserId = resolvedParams.userId
      ? Number(resolvedParams.userId)
      : session.id;
    userId =
      Number.isSafeInteger(requestedUserId) && requestedUserId > 0
        ? requestedUserId
        : session.id;
  }

  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-indigo-700 flex items-center justify-center font-sans">
          <div className="text-center space-y-2">
            <div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto"></div>
            <p className="text-xs text-slate-500 font-bold">
              กำลังโหลดข้อมูลผลงาน...
            </p>
          </div>
        </div>
      }
    >
      {resolvedParams.view === "legacy" ? (
        <LegacyDashboardClient
          userId={userId}
          previewMode={resolvedParams.preview === "1"}
          previewStoreCode={storeCode}
        />
      ) : (
        <DashboardClient
          userId={userId}
          initialStoreCode={storeCode}
          previewMode={resolvedParams.preview === "1"}
        />
      )}
    </Suspense>
  );
}
