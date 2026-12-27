import Link from "next/link";
import { redirect } from "next/navigation";
import { Eye, ShieldCheck } from "lucide-react";
import { getUserSession } from "@/utils/auth";

export default async function DeveloperHubPage() {
  const session = await getUserSession();
  if (session?.role !== "dev") redirect("/admin");

  return (
    <main className="min-h-screen bg-slate-100 px-4 py-10 text-slate-800">
      <div className="mx-auto max-w-4xl space-y-6">
        <header className="rounded-3xl border border-slate-200 bg-white p-7 shadow-sm">
          <div className="flex items-center gap-4">
            <div className="rounded-2xl bg-violet-800 p-4 text-white">
              <ShieldCheck size={28} />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-violet-700">
                Developer Control Center
              </p>
              <h1 className="mt-1 text-2xl font-black">
                สวัสดี {session.display_name || session.username}
              </h1>
              <p className="mt-1 text-sm text-slate-500">
                Role Dev แยกจากเครื่องมือ Admin และจำกัดไว้สำหรับบัญชี
                CONTROLLER
              </p>
            </div>
          </div>
        </header>

        <Link
          href="/dev/employee-preview"
          className="block rounded-2xl border border-violet-200 bg-white p-6 shadow-sm transition hover:border-violet-400 hover:shadow-md"
        >
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-violet-100 p-3 text-violet-800">
              <Eye size={22} />
            </div>
            <div>
              <h2 className="font-black">Preview หน้าเว็บพนักงาน</h2>
              <p className="mt-1 text-sm text-slate-500">
                เลือก Account และสาขาเพื่อตรวจสอบหน้าจอพนักงานโดยไม่บันทึกข้อมูลจริง
              </p>
            </div>
          </div>
        </Link>
      </div>
    </main>
  );
}
