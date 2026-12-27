import Link from "next/link";
import { redirect } from "next/navigation";
import { getUserSession } from "@/utils/auth";
import {
  Clock,
  Wallet,
  Target,
  ArrowRight,
  Shield,
  ExternalLink,
  ArrowLeft,
  LayoutDashboard,
  Tag, // 🟢 เพิ่ม icon สำหรับโปรโมชั่น/สินค้า
  PackageSearch,
  Film,
  PackagePlus,
  BadgeDollarSign,
  Users,
  MessageCircle,
} from "lucide-react";

export default async function AdminHubPage() {
  const session = await getUserSession();
  if (session?.role !== "admin") redirect("/login?next=/admin");

  const adminModules = [
    {
      title: "อนุมัติ KPI ทีม KOE",
      subtitle: "KOE Monthly KPI Approval",
      description: "ตรวจคะแนน KPI รายเดือน อนุมัติก่อนส่งยอดเข้าสรุปค่าใช้จ่าย",
      href: "/admin/koe-kpi",
      icon: BadgeDollarSign,
      badge: "รออนุมัติ",
      badgeColor: "bg-emerald-50 text-emerald-700 border-emerald-200",
      iconBg: "bg-emerald-700 text-white",
      hoverBorder: "hover:border-emerald-400 hover:shadow-md",
    },
    {
      title: "จัดการบัญชีผู้ใช้",
      subtitle: "User Accounts",
      description: "เพิ่มผู้ใช้ เปลี่ยนรหัสผ่าน และจัดการสถานะบัญชี",
      href: "/admin/users",
      icon: Users,
      badge: "ผู้ใช้งาน",
      badgeColor: "bg-blue-50 text-blue-700 border-blue-200",
      iconBg: "bg-blue-900 text-white",
      hoverBorder: "hover:border-blue-400 hover:shadow-md",
    },
    {
      title: "จัดการสิทธิ์ KOE",
      subtitle: "KOE & Area Access",
      description: "กำหนดผู้ใช้งาน KOE และ Area ที่รับผิดชอบ",
      href: "/admin/koe",
      icon: Users,
      badge: "สิทธิ์ผู้ใช้งาน",
      badgeColor: "bg-blue-50 text-blue-700 border-blue-200",
      iconBg: "bg-blue-900 text-white",
      hoverBorder: "hover:border-blue-400 hover:shadow-md",
    },
    {
      title: "รายงานการลงเวลาและค่าใช้จ่าย",
      subtitle: "Attendance & Expense Report",
      description:
        "ตรวจสอบประวัติ Check-in/Check-out, พิกัด GPS, รูปถ่ายปฏิบัติงาน และคำนวณค่าแรงรายวันสำหรับฝ่ายบัญชี",
      href: "/admin/attendance-expense",
      icon: Clock,
      badge: "การลงเวลา",
      badgeColor: "bg-blue-50 text-blue-700 border-blue-200",
      iconBg: "bg-blue-900 text-white",
      hoverBorder: "hover:border-blue-400 hover:shadow-md",
    },
    {
      title: "รายงานสรุปเงินเดือนและคอมมิชชั่น",
      subtitle: "Salary & Incentive Summary",
      description:
        "สรุปรายได้รวมพนักงาน PG (ค่าแรงรายวัน + ค่าคอมมิชชั่นสะสมตามรอบ Target ทุก 3 วัน) พร้อม Export Excel",
      href: "/admin/salary-summary",
      icon: Wallet,
      badge: "การเงิน/บัญชี",
      badgeColor: "bg-emerald-50 text-emerald-700 border-emerald-200",
      iconBg: "bg-emerald-600 text-white",
      hoverBorder: "hover:border-emerald-400 hover:shadow-md",
    },
    {
      title: "บันทึก KPI รายได้ BA",
      subtitle: "BA KPI Entry",
      description:
        "คีย์ยอด KPI รายเดือนแยก BA Supervisor, BA BKK และ BA UPC พร้อมรวมยอดเข้ารายงานส่งบัญชี",
      href: "/admin/kpi",
      icon: BadgeDollarSign,
      badge: "รายได้ BA",
      badgeColor: "bg-teal-50 text-teal-700 border-teal-200",
      iconBg: "bg-teal-700 text-white",
      hoverBorder: "hover:border-teal-400 hover:shadow-md",
    },
    {
      title: "สรุปยอดขายราย User แยก SKU",
      subtitle: "User Sales by SKU",
      description:
        "ตรวจสอบยอดขายรายพนักงานแยกตาม SKU ในช่วงวันที่ พร้อมสรุปจำนวนและมูลค่าขายเพื่ออนุมัติจ่ายและส่งต่อบัญชี",
      href: "/admin/user-sku-sales",
      icon: PackageSearch,
      badge: "อนุมัติยอดขาย",
      badgeColor: "bg-cyan-50 text-cyan-700 border-cyan-200",
      iconBg: "bg-cyan-700 text-white",
      hoverBorder: "hover:border-cyan-400 hover:shadow-md",
    },
    {
      title: "จัดการเป้าหมายการขายประจำสาขา",
      subtitle: "Store Target Management",
      description:
        "กำหนดเป้าหมายยอดขายประจำจุดปฏิบัติงาน คำนวณตามเกณฑ์ห้าง BigC (เขียว+ฟ้า 60 ชุด) และ Tops (เขียว+ฟ้า+ส้ม 60 ชุด)",
      href: "/admin/targets",
      icon: Target,
      badge: "เป้าหมายการขาย",
      badgeColor: "bg-amber-50 text-amber-700 border-amber-200",
      iconBg: "bg-amber-600 text-white",
      hoverBorder: "hover:border-amber-400 hover:shadow-md",
    },
    // 🟢 เมนูใหม่: ตั้งค่าเซ็ตโปรโมชั่น & รายการสินค้าประจำรอบ
    {
      title: "ตั้งค่าเซ็ตโปรโมชั่น & สินค้าประจำรอบ",
      subtitle: "Promotion Set & Product SKU Config",
      description:
        "กำหนดรอบโปรโมชั่น, จัดการรายการสินค้าที่ร่วมรายการ (กลุ่มเขียว/ฟ้า/ส้ม), ของแถม และเงื่อนไขราคาสำหรับการขายแต่ละรอบ",
      href: "/admin/promotions",
      icon: Tag,
      badge: "โปรโมชั่น/สินค้า",
      badgeColor: "bg-rose-50 text-rose-700 border-rose-200",
      iconBg: "bg-rose-600 text-white",
      hoverBorder: "hover:border-rose-400 hover:shadow-md",
    },
    {
      title: "จัดการแผนคอมมิชชั่นรวม",
      subtitle: "Monthly Commission Plans",
      description:
        "ตั้ง Target และขั้นคอมมิชชั่นรายเดือนต่อพนักงาน แล้วผูกหลายโปรโมชั่น/Account เข้ากับแผนเดียวกัน",
      href: "/admin/commission-plans",
      icon: Wallet,
      badge: "คอมมิชชั่น BA",
      badgeColor: "bg-emerald-50 text-emerald-700 border-emerald-200",
      iconBg: "bg-emerald-700 text-white",
      hoverBorder: "hover:border-emerald-400 hover:shadow-md",
    },
    {
      title: "เพิ่มสินค้าใน Master Products",
      subtitle: "Company & Competitor Product Catalog",
      description:
        "เพิ่มสินค้าเราและสินค้าคู่แข่งที่ยังไม่มีใน Master พร้อมกำหนด company_type เพื่อใช้ในแคมเปญและรายงานราคา",
      href: "/admin/products",
      icon: PackagePlus,
      badge: "Master สินค้า",
      badgeColor: "bg-teal-50 text-teal-700 border-teal-200",
      iconBg: "bg-teal-700 text-white",
      hoverBorder: "hover:border-teal-400 hover:shadow-md",
    },
    {
      title: "จัดการคลิปและเอกสารบรีฟโปรโมชั่น",
      subtitle: "Promotion Videos & Brief Documents",
      description:
        "เพิ่มหรือเปลี่ยนคลิปเชียร์ขายและเอกสารบรีฟ โดยผูกเนื้อหาแยกตามแคมเปญแต่ละรอบ",
      href: "/admin/promotion-briefs",
      icon: Film,
      badge: "สื่อแคมเปญ",
      badgeColor: "bg-cyan-50 text-cyan-700 border-cyan-200",
      iconBg: "bg-cyan-700 text-white",
      hoverBorder: "hover:border-cyan-400 hover:shadow-md",
    },
    {
      title: "Customer Portal & Activity Overview",
      subtitle: "Customer Sales & Field Report",
      description:
        "ดูสรุปภาพรวมยอดขายจริงเปรียบเทียบเป้าหมาย รายงานกิจกรรมและรูปถ่ายการปฏิบัติงานประจำวันของพนักงาน PG",
      href: "/customer-portal",
      icon: LayoutDashboard,
      badge: "แดชบอร์ดรีพอร์ต",
      badgeColor: "bg-purple-50 text-purple-700 border-purple-200",
      iconBg: "bg-purple-600 text-white",
      hoverBorder: "hover:border-purple-400 hover:shadow-md",
    },
  ];

  return (
    <div className="min-h-screen bg-slate-100 text-slate-800 font-sans antialiased p-6 md:p-10">
      <div className="max-w-7xl mx-auto space-y-8">
        {/* 🛡️ HEADER BAR */}
        <div className="bg-white p-6 rounded-3xl border border-slate-200/80 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="p-3.5 bg-slate-900 text-white rounded-2xl shadow-xs">
              <Shield size={28} />
            </div>
            <div className="text-left">
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-black text-slate-800 tracking-tight">
                  ระบบผู้ดูแลระบบ (Admin Management Hub)
                </h1>
                <span className="px-2.5 py-0.5 text-[10px] font-extrabold bg-rose-50 text-rose-700 rounded-full border border-rose-200 uppercase">
                  Push Girl Tools
                </span>
              </div>
              <p className="text-xs text-slate-400 font-medium mt-1">
                ศูนย์รวมเครื่องมือจัดการข้อมูลพนักงาน PG, การลงเวลา,
                โปรโมชั่นสินค้า และเป้าหมายการขาย
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Link
              href="/koe/chat"
              className="flex items-center gap-2 px-4 py-2.5 bg-blue-700 hover:bg-blue-800 text-white rounded-2xl text-xs font-bold transition cursor-pointer shadow-xs"
            >
              <MessageCircle size={16} />
              <span>ข้อความ</span>
            </Link>
            {/* ปุ่มเข้าสู่ Customer Portal */}
            <Link
              href="/customer-portal"
              className="flex items-center gap-2 px-4 py-2.5 bg-purple-600 hover:bg-purple-700 text-white rounded-2xl text-xs font-bold transition cursor-pointer shadow-xs"
            >
              <LayoutDashboard size={16} />
              <span>Customer Portal</span>
            </Link>

            {/* ปุ่มสลับกลับไปหน้า fmbd-admin-tools หลัก */}
            <a
              href="https://fmbd-admin-tools.vercel.app"
              className="flex items-center gap-2 px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-2xl text-xs font-bold border border-slate-200 transition cursor-pointer"
            >
              <ArrowLeft size={16} />
              <span>กลับ Admin Tools</span>
            </a>
          </div>
        </div>

        {/* 📌 MODULE CARDS GRID (ปรับเป็น Responsive 1 -> 2 -> 3 Cols เพื่อความสมดุล) */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {adminModules.map((item) => {
            const IconComponent = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`group bg-white p-6 rounded-3xl border border-slate-200 shadow-xs transition-all duration-200 flex flex-col justify-between ${item.hoverBorder}`}
              >
                <div className="space-y-4">
                  {/* Top Bar: Icon & Badge */}
                  <div className="flex items-center justify-between">
                    <div
                      className={`p-3.5 rounded-2xl ${item.iconBg} shadow-xs`}
                    >
                      <IconComponent size={24} />
                    </div>
                    <span
                      className={`text-[10px] font-bold px-2.5 py-1 rounded-lg border ${item.badgeColor}`}
                    >
                      {item.badge}
                    </span>
                  </div>

                  {/* Titles & Description */}
                  <div className="space-y-1.5 text-left">
                    <h2 className="text-base font-black text-slate-800 group-hover:text-blue-600 transition-colors">
                      {item.title}
                    </h2>
                    <span className="text-[11px] font-bold text-slate-400 block font-mono">
                      {item.subtitle}
                    </span>
                    <p className="text-xs text-slate-500 font-normal leading-relaxed pt-2">
                      {item.description}
                    </p>
                  </div>
                </div>

                {/* Footer Button Indicator */}
                <div className="pt-6 mt-4 border-t border-slate-100 flex items-center justify-between text-xs font-bold text-slate-700 group-hover:text-blue-600 transition-colors">
                  <span>เข้าสู่ระบบจัดการ</span>
                  <div className="p-1.5 rounded-xl bg-slate-50 group-hover:bg-blue-50 text-slate-400 group-hover:text-blue-600 transition-colors">
                    <ArrowRight size={16} />
                  </div>
                </div>
              </Link>
            );
          })}
        </div>

        {/* 🔗 EXTERNAL LINKING NOTICE */}
        <div className="bg-white/80 p-4 rounded-2xl border border-slate-200 text-center flex items-center justify-center gap-2 shadow-2xs">
          <ExternalLink size={15} className="text-slate-500" />
          <p className="text-xs font-medium text-slate-600">
            URL สำหรับนำไปเชื่อมโยงกับโปรเจกต์{" "}
            <code className="bg-slate-100 px-2 py-0.5 rounded border border-slate-200 font-mono font-bold text-slate-800">
              fmbd-admin-tools
            </code>{" "}
            คือ:{" "}
            <span className="font-mono font-bold text-blue-600">
              https://fmbd-push-girl-tools.vercel.app/admin
            </span>
          </p>
        </div>
      </div>
    </div>
  );
}
