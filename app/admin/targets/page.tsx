"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  Target,
  Save,
  Edit3,
  PlusCircle,
  RefreshCw,
  LayoutDashboard,
  Trash2,
  Search,
  ArrowLeft,
  CheckCircle2,
  Tag,
  DollarSign,
  Package,
  Plus,
  X,
  Barcode,
} from "lucide-react";
import Swal from "sweetalert2";
import {
  getStoreTargets,
  saveStoreTargetAction,
  getAvailableStores,
  deleteStoreTargetAction,
  getProducts,
  getTargetEmployeesAction,
} from "@/app/dashboard/actions";
import { getAllPromotionsAction } from "@/app/admin/promotions/actions";
import { matchesPromotionTarget } from "@/utils/target-scope";
import { matchesPromotionStaffGroup } from "@/utils/promotion-matching";
import { resolveTargetAccountRuleName } from "@/utils/target-account-rule";
import CampaignRevisionHistoryButton from "@/app/admin/components/CampaignRevisionHistoryButton";
import { useRouter } from "next/navigation";

// โปรโมชันที่ใช้กับร้านนี้: เปิดใช้งาน ตรงเป้าหมาย (ALL / รายสาขา / Account) และอิงตามวันที่ที่เลือก (หรือทั้งหมดเมื่อเปิดโหมดย้อนหลัง)
const isPromotionApplicable = (
  promo: any,
  context: {
    user_id?: unknown;
    store_code?: unknown;
    account?: unknown;
    company_tag?: unknown;
  },
  options?: { includeExpired?: boolean; refDate?: string },
) => {
  if (!promo?.is_active) return false;
  const effectiveDate =
    options?.refDate && /^\d{4}-\d{2}-\d{2}$/.test(options.refDate)
      ? options.refDate
      : new Date().toISOString().slice(0, 10);

  if (!options?.includeExpired) {
    if (promo.end_date && String(promo.end_date).slice(0, 10) < effectiveDate) {
      return false;
    }
  }
  if (options?.refDate && /^\d{4}-\d{2}-\d{2}$/.test(options.refDate)) {
    if (
      promo.start_date &&
      String(promo.start_date).slice(0, 10) > options.refDate
    ) {
      return false;
    }
    if (
      promo.end_date &&
      String(promo.end_date).slice(0, 10) < options.refDate
    ) {
      return false;
    }
  }

  if (
    String(context.user_id || "") &&
    !matchesPromotionStaffGroup(promo, context.company_tag)
  ) {
    return false;
  }
  if (
    String(context.user_id || "") &&
    String(promo.target_type || "").toUpperCase() !== "EMPLOYEE" &&
    String(promo.target_type || "").toUpperCase() !== "USER_ID"
  ) {
    return true;
  }
  return matchesPromotionTarget(promo, context);
};

export default function AdminTargetManagement() {
  const router = useRouter();
  const [targetsList, setTargetsList] = useState<any[]>([]);
  const [masterStores, setMasterStores] = useState<any[]>([]);
  const [targetEmployees, setTargetEmployees] = useState<any[]>([]);
  const [promotions, setPromotions] = useState<any[]>([]);
  const [productsList, setProductsList] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [isEditing, setIsEditing] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  // State สำหรับโหมดย้อนหลัง / วันที่อ้างอิงในการเลือกแคมเปญ (อยู่ข้างใน function component)
  const [includeExpiredPromotions, setIncludeExpiredPromotions] =
    useState(true);
  const [referenceDate, setReferenceDate] = useState("");

  // States หลัก
  const [storeCode, setStoreCode] = useState("");
  const [storeName, setStoreName] = useState("");
  const [scopeType, setScopeType] = useState<
    "STORE_CODE" | "ACCOUNT" | "EMPLOYEE"
  >("STORE_CODE");
  const [scopeValue, setScopeValue] = useState("");
  const [promotionId, setPromotionId] = useState("");
  const [promotionName, setPromotionName] = useState("");
  const [targetPeriod, setTargetPeriod] = useState<"DAILY" | "MONTHLY">(
    "DAILY",
  );

  // 🔄 State แถวสินค้า รองรับระบบเลือกแบบ Cascading (Company -> Category -> Brand -> Product)
  const [productRows, setProductRows] = useState<
    Array<{
      company: string;
      category: string;
      brand: string;
      productId: string;
      target: number;
      price: number;
    }>
  >([
    {
      company: "",
      category: "",
      brand: "",
      productId: "",
      target: 30,
      price: 150,
    },
    {
      company: "",
      category: "",
      brand: "",
      productId: "",
      target: 30,
      price: 142,
    },
  ]);

  const selectedPromotion = promotions.find(
    (promotion) => String(promotion.id) === String(promotionId),
  );
  const ruleAccountName = resolveTargetAccountRuleName(
    selectedPromotion,
    scopeType,
    scopeValue,
    masterStores,
  );

  const targetSetsCounted = productRows.reduce(
    (sum, row) => sum + Number(row.target || 0),
    0,
  );

  const totalCalculatedRevenue = productRows.reduce(
    (sum, row) => sum + Number(row.target || 0) * Number(row.price || 0),
    0,
  );

  // 🔄 ดึงข้อมูลร้านค้า, สินค้า และเป้าหมายจาก Database
  const initPageData = async () => {
    setLoading(true);
    setLoadError("");
    try {
      const [
        storesRes,
        targetsRes,
        productsRes,
        promotionsRes,
        employeesRes,
      ] =
        await Promise.all([
          getAvailableStores(),
          getStoreTargets(),
          getProducts(),
          getAllPromotionsAction(),
          getTargetEmployeesAction(),
        ]);

      if (!storesRes.success)
        throw new Error(storesRes.message || "โหลดข้อมูลสาขาไม่สำเร็จ");
      if (!targetsRes.success)
        throw new Error(targetsRes.message || "โหลดข้อมูล Target ไม่สำเร็จ");
      if (!productsRes.success)
        throw new Error(productsRes.message || "โหลดข้อมูลสินค้าไม่สำเร็จ");
      if (!promotionsRes.success)
        throw new Error(
          promotionsRes.message || "โหลดข้อมูลรอบโปรโมชั่นไม่สำเร็จ",
        );
      if (!employeesRes.success)
        throw new Error(employeesRes.message || "โหลดรายชื่อพนักงานไม่สำเร็จ");

      setMasterStores(storesRes.data || []);
      setTargetsList(targetsRes.data || []);
      setProductsList(productsRes.data || []);
      setPromotions(promotionsRes.promotions || []);
      setTargetEmployees(employeesRes.data || []);
    } catch (error) {
      console.error("Error loading page data:", error);
      setLoadError(
        error instanceof Error ? error.message : "โหลดข้อมูลไม่สำเร็จ",
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    initPageData();
  }, []);

  const getScopeContext = (
    type: "STORE_CODE" | "ACCOUNT" | "EMPLOYEE" = scopeType,
    value = scopeValue,
  ) => {
    if (type === "EMPLOYEE") {
      const employee = targetEmployees.find(
        (item) => String(item.id) === String(value),
      );
      return { user_id: value, company_tag: employee?.company_tag };
    }
    if (type === "ACCOUNT") return { account: value };
    const store = masterStores.find((item) => item.store_code === value);
    return {
      store_code: value,
      account: store?.account,
      company_tag: store?.company_tag,
    };
  };

  const handleScopeTypeChange = (
    nextType: "STORE_CODE" | "ACCOUNT" | "EMPLOYEE",
  ) => {
    setScopeType(nextType);
    setScopeValue("");
    setStoreCode("");
    setStoreName("");
    setPromotionId("");
    setPromotionName("");
    setTargetPeriod("DAILY");
  };

  const handleScopeValueChange = (value: string) => {
    setScopeValue(value);
    if (scopeType === "STORE_CODE") {
      handleStoreChange(value);
      return;
    }

    setStoreCode("");
    const selected =
      scopeType === "EMPLOYEE"
        ? targetEmployees.find((employee) => String(employee.id) === value)
        : null;
    const label =
      scopeType === "EMPLOYEE"
        ? selected?.display_name || selected?.username || value
        : value;
    setStoreName(label);
    const context =
      scopeType === "EMPLOYEE"
        ? {
            user_id: value,
            company_tag: selected?.company_tag,
          }
        : { account: value };
    const stillApplicable = promotions.some(
      (promotion) =>
        String(promotion.id) === String(promotionId) &&
        isPromotionApplicable(promotion, context),
    );
    if (!stillApplicable) {
      setPromotionId("");
      setPromotionName("");
      setTargetPeriod("DAILY");
    }
  };

  const handleStoreChange = (selectedCode: string) => {
    setScopeValue(selectedCode);
    setStoreCode(selectedCode);
    const foundStore = masterStores.find((s) => s.store_code === selectedCode);
    setStoreName(foundStore ? foundStore.store_name : "");
    const stillApplicable = promotions.some(
      (p) =>
        String(p.id) === String(promotionId) &&
        isPromotionApplicable(p, {
          store_code: selectedCode,
          account: foundStore?.account,
          company_tag: foundStore?.company_tag,
        }),
    );
    if (!stillApplicable) {
      setPromotionId("");
      setPromotionName("");
      setTargetPeriod("DAILY");
    }
  };

  const handlePromotionChange = (promoId: string) => {
    setPromotionId(promoId);
    const found = promotions.find((p) => String(p.id) === String(promoId));
    setPromotionName(found?.campaign_title || "");
    setTargetPeriod(found?.calculation_period || "DAILY");

    const ourItems = (found?.items || []).filter(
      (item: any) => item.item_scope !== "COMPETITOR",
    );
    if (ourItems.length === 0) return;
    setProductRows(
      ourItems.map((item: any) => {
        const code = String(item.product_code || "");
        const prod = productsList.find(
          (p) => String(p.code) === code || String(p.id) === code,
        );
        return {
          company: prod?.company || "",
          category: prod?.category || "",
          brand: prod?.brand || "",
          productId: prod ? String(prod.id) : "",
          target: Number(item.target_qty || 0),
          price: Number(item.price) || prod?.default_price || prod?.price || 0,
        };
      }),
    );
  };

  const handleAddProductRow = () => {
    setProductRows([
      ...productRows,
      {
        company: "",
        category: "",
        brand: "",
        productId: "",
        target: 20,
        price: 100,
      },
    ]);
  };

  const handleRemoveProductRow = (index: number) => {
    if (productRows.length === 1) {
      Swal.fire("แจ้งเตือน", "ต้องมีสินค้าอย่างน้อย 1 รายการค่ะ", "warning");
      return;
    }
    setProductRows(productRows.filter((_, i) => i !== index));
  };

  const handleProductRowChange = (index: number, field: string, value: any) => {
    const updated = [...productRows];
    const currentRow = updated[index];

    if (field === "company") {
      currentRow.company = value;
      currentRow.category = "";
      currentRow.brand = "";
      currentRow.productId = "";
      currentRow.price = 100;
    } else if (field === "category") {
      currentRow.category = value;
      currentRow.brand = "";
      currentRow.productId = "";
      currentRow.price = 100;
    } else if (field === "brand") {
      currentRow.brand = value;
      currentRow.productId = "";
      currentRow.price = 100;
    } else if (field === "productId") {
      currentRow.productId = value;
      const selectedProd = productsList.find(
        (p) => String(p.id) === String(value),
      );
      if (selectedProd) {
        currentRow.price =
          selectedProd.default_price || selectedProd.price || 100;
      }
    } else {
      (currentRow as any)[field] = value;
    }

    setProductRows(updated);
  };

  const handleEditClick = (item: any) => {
    setIsEditing(true);
    setEditId(item.id || null);
    const itemScopeType =
      (item.scope_type as "STORE_CODE" | "ACCOUNT" | "EMPLOYEE") ||
      "STORE_CODE";
    const itemScopeValue = String(
      item.scope_value || item.store_code || "",
    );
    setScopeType(itemScopeType);
    setScopeValue(itemScopeValue);
    setStoreCode(itemScopeType === "STORE_CODE" ? itemScopeValue : "");
    setStoreName(item.scope_label || item.store_name || "");
    setPromotionId(item.promotion_id || "");
    setPromotionName(item.promotion_name || "");
    const linkedPromotion = promotions.find(
      (promotion) => String(promotion.id) === String(item.promotion_id),
    );
    setTargetPeriod(
      item.calculation_period || linkedPromotion?.calculation_period || "DAILY",
    );

    const legacyTargets = [
      item.target_green90,
      item.target_blue90,
      item.target_orange100,
    ];
    const legacyPrices = [
      item.price_green90,
      item.price_blue90,
      item.price_orange100,
    ];
    const savedRows: Array<{
      company: string;
      category: string;
      brand: string;
      productId: string;
      target: number;
      price: number;
    }> =
      Array.isArray(item.product_targets) && item.product_targets.length > 0
        ? item.product_targets.map((row: any) => {
            const productId = row.product_id;
            const foundProd = productsList.find(
              (product) => String(product.id) === String(productId),
            );

            return {
              company: foundProd?.company || "",
              category: foundProd?.category || "",
              brand: foundProd?.brand || "",
              productId: productId == null ? "" : String(productId),
              target: Number(row.target || 0),
              price: Number(row.price || 0),
            };
          })
        : Array.from({ length: 10 }, (_, index) => {
            const productId = item[`product${index + 1}_id`];
            const foundProd = productsList.find(
              (product) => String(product.id) === String(productId),
            );

            return {
              company: foundProd?.company || "",
              category: foundProd?.category || "",
              brand: foundProd?.brand || "",
              productId: productId == null ? "" : String(productId),
              target: Number(
                item[`target${index + 1}`] ?? legacyTargets[index] ?? 0,
              ),
              price: Number(
                item[`price${index + 1}`] ?? legacyPrices[index] ?? 0,
              ),
            };
          });
    const lastConfiguredRow = savedRows.reduce(
      (lastIndex, row, index) =>
        row.productId || row.target !== 0 || row.price !== 0
          ? index
          : lastIndex,
      -1,
    );

    if (Array.isArray(item.product_targets) && item.product_targets.length) {
      setProductRows(savedRows);
    } else if (lastConfiguredRow >= 0) {
      setProductRows(savedRows.slice(0, lastConfiguredRow + 1));
    } else {
      setProductRows([
        {
          company: "",
          category: "",
          brand: "",
          productId: "",
          target: 30,
          price: 150,
        },
        {
          company: "",
          category: "",
          brand: "",
          productId: "",
          target: 30,
          price: 142,
        },
      ]);
    }

    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleDeleteClick = async (
    targetId: number | string,
    name: string,
  ) => {
    const result = await Swal.fire({
      title: "ยืนยันการลบเป้าหมาย?",
      text: `คุณต้องการลบเป้าหมายของ ${name} ใช่หรือไม่?`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#ef4444",
      cancelButtonColor: "#64748b",
      confirmButtonText: "ลบรายการ",
      cancelButtonText: "ยกเลิก",
    });

    if (result.isConfirmed) {
      setLoading(true);
      const res = await deleteStoreTargetAction(targetId);
      if (res.success) {
        Swal.fire(
          "ลบสำเร็จ",
          `ลบเป้าหมายของ ${name} เรียบร้อยแล้ว`,
          "success",
        );
        initPageData();
      } else {
        Swal.fire("เกิดข้อผิดพลาด", res.message, "error");
        setLoading(false);
      }
    }
  };

  const resetForm = () => {
    setIsEditing(false);
    setEditId(null);
    setStoreCode("");
    setStoreName("");
    setScopeType("STORE_CODE");
    setScopeValue("");
    setPromotionId("");
    setPromotionName("");
    setTargetPeriod("DAILY");
    setProductRows([
      {
        company: "",
        category: "",
        brand: "",
        productId: "",
        target: 30,
        price: 150,
      },
      {
        company: "",
        category: "",
        brand: "",
        productId: "",
        target: 30,
        price: 142,
      },
    ]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scopeValue) {
      Swal.fire(
        "ข้อมูลไม่ครบ",
        "กรุณาเลือกพนักงาน สาขา หรือ Account ที่ต้องการตั้งเป้าหมาย",
        "warning",
      );
      return;
    }

    setIsSubmitting(true);
    const payload = {
      ...(editId ? { id: editId } : {}),
      scope_type: scopeType,
      scope_value: scopeValue,
      scope_label: storeName,
      store_code: scopeType === "STORE_CODE" ? storeCode : "",
      store_name: storeName,
      promotion_id: promotionId || null,
      promotion_name: promotionName || null,
      promotion_title: promotionName || null,
      calculation_period: targetPeriod,
      target_type: promotionId ? "PROMOTION_THEME" : "STANDARD",
      target_value: promotionId || "STANDARD",
      target_round: promotionName || null,
      target_green90: productRows[0]?.target || 0,
      target_blue90: productRows[1]?.target || 0,
      target_orange100: productRows[2]?.target || 0,
      price_green90: productRows[0]?.price || 0,
      price_blue90: productRows[1]?.price || 0,
      price_orange100: productRows[2]?.price || 0,
      products: productRows.map((row) => ({
        product_id: row.productId || null,
        target: Number(row.target || 0),
        price: Number(row.price || 0),
      })),
    };

    const res = await saveStoreTargetAction(payload);
    setIsSubmitting(false);

    if (res.success) {
      Swal.fire({
        title: "บันทึกสำเร็จ",
        text: `ตั้งเป้าหมายและผูกสินค้าสำหรับ ${storeName} เรียบร้อยแล้วค่ะ`,
        icon: "success",
        confirmButtonColor: "#1e3a8a",
      });
      resetForm();
      initPageData();
    } else {
      Swal.fire("เกิดข้อผิดพลาด", res.message, "error");
    }
  };

  const filteredTargets = targetsList.filter(
    (item) =>
      String(item.scope_label || item.store_name || "")
        .toLowerCase()
        .includes(searchTerm.toLowerCase()) ||
      String(item.scope_value || item.store_code || "")
        .toLowerCase()
        .includes(searchTerm.toLowerCase()) ||
      item.promotion_name?.toLowerCase().includes(searchTerm.toLowerCase()),
  );

  return (
    <div className="min-h-screen bg-blue-800 text-slate-800 font-sans antialiased">
      {/* HEADER TOP BAR */}
      <nav className="bg-green-400 border-b border-slate-200 sticky top-0 z-40 shadow-xs">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="bg-slate-900 text-white p-2 rounded-xl">
              <Target size={18} />
            </div>
            <div className="text-left">
              <span className="text-xs font-bold text-red-600 block tracking-wider">
                BACKEND MANAGEMENT
              </span>
              <span className="text-sm font-black text-slate-800 block -mt-0.5">
                ระบบจัดการ Target และเลือกสินค้าจากตาราง Products
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/admin"
              className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl border border-slate-200 transition cursor-pointer"
            >
              <ArrowLeft size={14} /> หน้าหลัก Admin
            </Link>

            <button
              onClick={() => router.push("/customer-portal")}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-900 text-white font-bold text-xs rounded-xl transition cursor-pointer"
            >
              <LayoutDashboard size={14} /> ดูรีพอร์ตรวม
            </button>
          </div>
        </div>
      </nav>

      {loadError && (
        <div
          role="alert"
          className="mx-auto mt-4 flex max-w-7xl items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-bold text-red-800"
        >
          <span>{loadError}</span>
          <button
            type="button"
            onClick={() => void initPageData()}
            disabled={loading}
            className="shrink-0 rounded-lg bg-red-700 px-3 py-1.5 text-white disabled:opacity-50"
          >
            ลองอีกครั้ง
          </button>
        </div>
      )}

      {/* MAIN BODY CONTENT */}
      <main className="max-w-7xl mx-auto px-6 py-6 grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* 📋 ฝั่งซ้าย: ฟอร์มตั้งเป้าหมายและเลือกสินค้า */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs h-fit space-y-4 text-left">
          <div className="flex justify-between items-center border-b border-slate-100 pb-3">
            <h3 className="text-sm font-black text-slate-800 flex items-center gap-1.5">
              {isEditing ? (
                <Edit3 size={16} className="text-amber-500" />
              ) : (
                <PlusCircle size={16} className="text-blue-600" />
              )}
              {isEditing ? "แก้ไขเป้าหมายและสินค้า" : "ตั้งค่า Target ใหม่"}
            </h3>
            {isEditing && (
              <button
                type="button"
                onClick={resetForm}
                className="text-[10px] bg-slate-100 hover:bg-slate-200 text-slate-500 px-2 py-1 rounded-md font-bold transition cursor-pointer"
              >
                ยกเลิกแก้ไข
              </button>
            )}
          </div>
          {isEditing && (
            <p className="rounded-lg border border-amber-200 bg-amber-50 p-2 text-[10px] font-bold text-amber-900">
              การแก้ Target จะมีผลย้อนหลังกับรายงานในขอบเขตนี้
              และบันทึกค่าเดิมไว้ในประวัติ
            </p>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1">
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-wider block">
                1. ขอบเขต Target
              </label>
              <select
                value={scopeType}
                onChange={(event) =>
                  handleScopeTypeChange(
                    event.target.value as "STORE_CODE" | "ACCOUNT" | "EMPLOYEE",
                  )
                }
                disabled={isEditing}
                className="w-full px-3 py-2 border rounded-xl text-xs font-bold text-slate-800 bg-white disabled:bg-slate-50 disabled:text-slate-400"
              >
                <option value="EMPLOYEE">รายบุคคล</option>
                <option value="STORE_CODE">รายสาขา</option>
                <option value="ACCOUNT">ราย Account</option>
              </select>
            </div>

            {scopeType === "STORE_CODE" && (
              <div className="space-y-1">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-wider block">
                  เลือกสาขา
                </label>
                <select
                  value={scopeValue}
                  onChange={(event) => handleScopeValueChange(event.target.value)}
                  disabled={isEditing}
                  required
                  className="w-full px-3 py-2 border rounded-xl text-xs font-bold text-slate-800 bg-white disabled:bg-slate-50"
                >
                  <option value="">-- กรุณาเลือกสาขา --</option>
                  {masterStores.map((store) => (
                    <option key={store.id} value={store.store_code}>
                      {store.store_name} ({store.account || "-"})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {scopeType === "ACCOUNT" && (
              <div className="space-y-1">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-wider block">
                  เลือก Account
                </label>
                <select
                  value={scopeValue}
                  onChange={(event) => handleScopeValueChange(event.target.value)}
                  disabled={isEditing}
                  required
                  className="w-full px-3 py-2 border rounded-xl text-xs font-bold text-slate-800 bg-white disabled:bg-slate-50"
                >
                  <option value="">-- กรุณาเลือก Account --</option>
                  {Array.from(
                    new Set(masterStores.map((store) => store.account).filter(Boolean)),
                  )
                    .sort()
                    .map((account) => (
                      <option key={account} value={account}>
                        {account}
                      </option>
                    ))}
                </select>
              </div>
            )}

            {scopeType === "EMPLOYEE" && (
              <div className="space-y-1">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-wider block">
                  เลือกพนักงาน PG/BA
                </label>
                <select
                  value={scopeValue}
                  onChange={(event) => handleScopeValueChange(event.target.value)}
                  disabled={isEditing}
                  required
                  className="w-full px-3 py-2 border rounded-xl text-xs font-bold text-slate-800 bg-white disabled:bg-slate-50"
                >
                  <option value="">-- กรุณาเลือกพนักงาน --</option>
                  {targetEmployees.map((employee) => (
                    <option key={employee.id} value={employee.id}>
                      {employee.display_name || employee.username || employee.id}
                      {employee.employee_id ? ` (${employee.employee_id})` : ""}
                      {employee.company_tag ? ` - ${employee.company_tag}` : ""}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* เลือกรอบโปรโมชั่น */}
            <div className="space-y-1.5">
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-wider block">
                2. รอบโปรโมชั่น / ธีมการจัดรายการ (ถ้ามี)
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="date"
                  value={referenceDate}
                  onChange={(e) => setReferenceDate(e.target.value)}
                  title="กรองแคมเปญตามวันที่ที่ต้องการ (เว้นว่างเพื่อไม่อิงวันที่เฉพาะเจาะจง)"
                  className="w-full px-2.5 py-1.5 border rounded-xl text-[11px] font-bold text-slate-700 bg-slate-50"
                />
                <label className="flex items-center gap-1.5 px-2.5 py-1.5 border rounded-xl text-[11px] font-bold text-slate-700 bg-slate-50 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeExpiredPromotions}
                    onChange={(e) =>
                      setIncludeExpiredPromotions(e.target.checked)
                    }
                  />
                  รวมแคมเปญที่สิ้นสุดแล้ว (ย้อนหลัง)
                </label>
              </div>
              <div className="relative">
                <Tag
                  className="absolute left-3 top-2.5 text-slate-400"
                  size={14}
                />
                <select
                  value={promotionId}
                  onChange={(e) => handlePromotionChange(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 border rounded-xl text-xs font-bold text-slate-800 bg-white focus:outline-hidden focus:border-blue-500"
                >
                  <option value="">-- ใช้ราคาและเป้ามาตรฐานทั่วไป --</option>
                  {promotions
                    .filter(
                      (p) =>
                        String(p.id) === String(promotionId) ||
                        isPromotionApplicable(
                          p,
                          getScopeContext(),
                          {
                            includeExpired: includeExpiredPromotions,
                            refDate: referenceDate,
                          },
                        ),
                    )
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.campaign_title}
                        {p.start_date || p.end_date
                          ? ` (${p.start_date?.slice(0, 10) || "-"} ถึง ${p.end_date?.slice(0, 10) || "-"})`
                          : ""}
                      </option>
                    ))}
                </select>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-wider block">
                3. รอบคำนวณ Target
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setTargetPeriod("DAILY")}
                  aria-pressed={targetPeriod === "DAILY"}
                  className={`rounded-lg border px-3 py-2 text-xs font-bold ${targetPeriod === "DAILY" ? "border-blue-800 bg-blue-800 text-white" : "border-slate-300 bg-white text-slate-700"}`}
                >
                  รายวัน
                </button>
                <button
                  type="button"
                  onClick={() => setTargetPeriod("MONTHLY")}
                  aria-pressed={targetPeriod === "MONTHLY"}
                  className={`rounded-lg border px-3 py-2 text-xs font-bold ${targetPeriod === "MONTHLY" ? "border-blue-800 bg-blue-800 text-white" : "border-slate-300 bg-white text-slate-700"}`}
                >
                  รายเดือน (เต็มเดือน)
                </button>
              </div>
              <p className="text-[10px] text-slate-500">
                {targetPeriod === "MONTHLY"
                  ? "จำนวน Target ของสินค้าทั้งหมดเป็นเป้ารวมของเดือน"
                  : "จำนวน Target ของสินค้าเริ่มนับใหม่ในแต่ละวัน"}
              </p>
            </div>

            {scopeValue && (
              <div className="p-2.5 rounded-xl text-[11px] font-medium border transition-all">
                {scopeType === "EMPLOYEE" ? (
                  <div className="bg-indigo-50 text-indigo-800 border-indigo-200 flex items-center gap-2 p-1.5 rounded-lg">
                    <CheckCircle2
                      size={16}
                      className="text-indigo-600 shrink-0"
                    />
                    <div>
                      <span className="font-bold block">
                        Target รายบุคคล:
                      </span>
                      <span>รวมผลงานทุกสาขาและ Account ของเดือน</span>
                    </div>
                  </div>
                ) : ruleAccountName ? (
                  <div className="bg-indigo-50 text-indigo-800 border-indigo-200 flex items-center gap-2 p-1.5 rounded-lg">
                    <CheckCircle2
                      size={16}
                      className="text-indigo-600 shrink-0"
                    />
                    <div>
                      <span className="font-bold block">
                        {ruleAccountName} Rule:
                      </span>
                      <span>
                        {selectedPromotion
                          ? "รวมสินค้าทุกรายการในโปรโมชั่นที่เลือก"
                          : "รวมสินค้าทุกรายการที่ตั้งเป้า"}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="bg-blue-50 text-blue-800 border-blue-200 flex items-center gap-2 p-1.5 rounded-lg">
                    <CheckCircle2
                      size={16}
                      className="text-blue-600 shrink-0"
                    />
                    <div>
                      <span className="font-bold block">เกณฑ์ Target:</span>
                      <span>รวมสินค้าทุกรายการที่ตั้งเป้า</span>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ส่วนเลือกสินค้าแบบเรียงลำดับ (Company -> Category -> Brand -> Descriptions + Barcode อัตโนมัติ) */}
            <div className="space-y-3 pt-2 border-t border-slate-100">
              <div className="flex justify-between items-center">
                <span className="text-[11px] font-black text-slate-700 flex items-center gap-1">
                  <Package size={13} className="text-blue-600" />
                  4. เลือกสินค้าจากตาราง Products (Company $\rightarrow$
                  Category $\rightarrow$ Brand)
                </span>
                <button
                  type="button"
                  onClick={handleAddProductRow}
                  className="flex items-center gap-1 bg-blue-50 hover:bg-blue-100 text-blue-700 px-2.5 py-1 rounded-lg text-[10px] font-bold transition cursor-pointer"
                >
                  <Plus size={12} /> เพิ่มสินค้า
                </button>
              </div>

              <div className="space-y-3">
                {productRows.map((row, index) => {
                  const availableCompanies = Array.from(
                    new Set(productsList.map((p) => p.company).filter(Boolean)),
                  );
                  const availableCategories = Array.from(
                    new Set(
                      productsList
                        .filter(
                          (p) => !row.company || p.company === row.company,
                        )
                        .map((p) => p.category)
                        .filter(Boolean),
                    ),
                  );
                  const availableBrands = Array.from(
                    new Set(
                      productsList
                        .filter(
                          (p) =>
                            (!row.company || p.company === row.company) &&
                            (!row.category || p.category === row.category),
                        )
                        .map((p) => p.brand)
                        .filter(Boolean),
                    ),
                  );
                  const availableProducts = productsList.filter(
                    (p) =>
                      (!row.company || p.company === row.company) &&
                      (!row.category || p.category === row.category) &&
                      (!row.brand || p.brand === row.brand),
                  );

                  const selectedProductObj = productsList.find(
                    (p) => String(p.id) === String(row.productId),
                  );
                  const displayBarcode = selectedProductObj
                    ? selectedProductObj.barcode
                    : "-";

                  return (
                    <div
                      key={index}
                      className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5 relative"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-800">
                          สินค้าที่ {index + 1}
                        </span>
                        {productRows.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveProductRow(index)}
                            className="text-slate-400 hover:text-rose-600 transition cursor-pointer p-1"
                            title="ลบสินค้ารายการนี้"
                          >
                            <X size={14} />
                          </button>
                        )}
                      </div>

                      {/* 1. เลือก Company */}
                      <div>
                        <label className="text-[9px] font-bold text-slate-400 block mb-0.5">
                          บริษัท (Company)
                        </label>
                        <select
                          value={row.company}
                          onChange={(e) =>
                            handleProductRowChange(
                              index,
                              "company",
                              e.target.value,
                            )
                          }
                          className="w-full px-2.5 py-1.5 border rounded-lg text-xs font-bold bg-white text-slate-800"
                        >
                          <option value="">-- เลือกบริษัท --</option>
                          {availableCompanies.map((comp, idx) => (
                            <option key={idx} value={comp}>
                              {comp}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* 2. เลือก Category */}
                      <div>
                        <label className="text-[9px] font-bold text-slate-400 block mb-0.5">
                          หมวดหมู่ (Category)
                        </label>
                        <select
                          value={row.category}
                          onChange={(e) =>
                            handleProductRowChange(
                              index,
                              "category",
                              e.target.value,
                            )
                          }
                          disabled={!row.company}
                          className="w-full px-2.5 py-1.5 border rounded-lg text-xs font-bold bg-white text-slate-800 disabled:bg-slate-100 disabled:text-slate-400"
                        >
                          <option value="">-- เลือกหมวดหมู่ --</option>
                          {availableCategories.map((cat, idx) => (
                            <option key={idx} value={cat}>
                              {cat}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* 3. เลือก Brand */}
                      <div>
                        <label className="text-[9px] font-bold text-slate-400 block mb-0.5">
                          แบรนด์ (Brand)
                        </label>
                        <select
                          value={row.brand}
                          onChange={(e) =>
                            handleProductRowChange(
                              index,
                              "brand",
                              e.target.value,
                            )
                          }
                          disabled={!row.category}
                          className="w-full px-2.5 py-1.5 border rounded-lg text-xs font-bold bg-white text-slate-800 disabled:bg-slate-100 disabled:text-slate-400"
                        >
                          <option value="">-- เลือกแบรนด์ --</option>
                          {availableBrands.map((b, idx) => (
                            <option key={idx} value={b}>
                              {b}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* 4. เลือก Descriptions (ชื่อสินค้า) */}
                      <div>
                        <label className="text-[9px] font-bold text-slate-400 block mb-0.5">
                          รายการสินค้า (Descriptions)
                        </label>
                        <select
                          value={row.productId}
                          onChange={(e) =>
                            handleProductRowChange(
                              index,
                              "productId",
                              e.target.value,
                            )
                          }
                          disabled={!row.brand}
                          className="w-full px-2.5 py-1.5 border rounded-lg text-xs font-bold bg-white text-slate-800 disabled:bg-slate-100 disabled:text-slate-400"
                        >
                          <option value="">-- เลือกสินค้า --</option>
                          {availableProducts.map((prod) => (
                            <option key={prod.id} value={prod.id}>
                              [{prod.code || "N/A"}]{" "}
                              {prod.descriptions || prod.name} (
                              {prod.pack_name || "Standard"})
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* แสดง Barcode อัตโนมัติ */}
                      <div className="flex items-center justify-between bg-white px-2.5 py-1.5 rounded-lg border border-slate-200">
                        <span className="text-[10px] text-slate-400 flex items-center gap-1 font-bold">
                          <Barcode size={13} className="text-blue-600" />{" "}
                          Barcode:
                        </span>
                        <span className="text-xs font-mono font-black text-slate-700">
                          {displayBarcode}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2 pt-1">
                        <div>
                          <label className="text-[9px] text-slate-500 block">
                            {targetPeriod === "MONTHLY"
                              ? "เป้า (ชุด/เดือน)"
                              : "เป้า (ชุด/วัน)"}
                          </label>
                          <input
                            type="number"
                            min="0"
                            value={row.target}
                            onChange={(e) =>
                              handleProductRowChange(
                                index,
                                "target",
                                Number(e.target.value),
                              )
                            }
                            className="w-full px-2.5 py-1.5 border rounded-lg text-xs font-mono font-bold text-slate-800 bg-white"
                          />
                        </div>
                        <div>
                          <label className="text-[9px] text-slate-500 block">
                            ราคาขายต่อหน่วย (บาท)
                          </label>
                          <input
                            type="number"
                            min="0"
                            value={row.price}
                            onChange={(e) =>
                              handleProductRowChange(
                                index,
                                "price",
                                Number(e.target.value),
                              )
                            }
                            className="w-full px-2.5 py-1.5 border rounded-lg text-xs font-mono font-bold text-blue-700 bg-white"
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* กล่องสรุปผลคำนวณ */}
            <div className="bg-slate-900 text-white p-3.5 rounded-xl space-y-2 text-[11px]">
              <div className="flex items-center justify-between border-b border-slate-800 pb-1.5">
                <div className="flex items-center gap-1 text-amber-400 font-bold">
                  <DollarSign size={13} /> สรุปเป้าหมาย & รายได้น้องเชียร์
                </div>
                {scopeValue && ruleAccountName && (
                  <span
                    className="text-[9px] px-2 py-0.5 rounded-md font-bold uppercase bg-indigo-900 text-indigo-300 border border-indigo-700"
                  >
                    {ruleAccountName} Rule
                  </span>
                )}
              </div>

              <div className="flex justify-between font-bold">
                <span className="text-slate-400">Target รวม:</span>
                <span
                  className={`font-mono text-xs font-black ${
                    targetSetsCounted >= 60
                      ? "text-emerald-400"
                      : "text-amber-400"
                  }`}
                >
                  {targetSetsCounted.toLocaleString()} แพ็ค
                </span>
              </div>

              <div className="flex justify-between font-bold pt-1 border-t border-slate-800/60">
                <span className="text-slate-300">เป้าหมายมูลค่าขายรวม:</span>
                <span className="text-emerald-400 font-mono font-black text-xs">
                  {totalCalculatedRevenue.toLocaleString()} ฿
                </span>
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className={`w-full py-2.5 rounded-xl text-xs font-black text-white shadow-xs transition flex items-center justify-center gap-2 cursor-pointer ${
                isEditing
                  ? "bg-amber-500 hover:bg-amber-600"
                  : "bg-blue-600 hover:bg-blue-700"
              } disabled:opacity-50`}
            >
              {isSubmitting ? (
                <RefreshCw size={14} className="animate-spin" />
              ) : (
                <Save size={14} />
              )}
              {isEditing
                ? "อัปเดตเป้าหมายและสินค้า"
                : "บันทึกและเปิดใช้งาน Target"}
            </button>
          </form>
        </div>

        {/* 📊 ฝั่งขวา: ตารางแสดงรายการเป้าหมายปัจจุบัน */}
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden lg:col-span-2 flex flex-col">
          <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 text-left">
            <div>
              <h3 className="text-sm font-black text-slate-800">
                รายการเป้าหมายและการผูกสินค้าในระบบ
              </h3>
              <p className="text-[11px] text-slate-400 font-bold">
                ข้อมูลสินค้า เป้าหมาย และราคาที่ดึงจากตาราง products
                สำหรับคำนวณผลงาน
              </p>
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <div className="relative flex-1 sm:w-48">
                <Search
                  className="absolute left-2.5 top-2.5 text-slate-400"
                  size={12}
                />
                <input
                  type="text"
                  placeholder="ค้นหาสาขา / โปรโมชั่น..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-8 pr-2 py-1.5 border rounded-xl text-[11px] bg-slate-50 focus:bg-white focus:outline-hidden focus:border-blue-500 font-medium"
                />
              </div>

              <button
                onClick={initPageData}
                className={`p-2 rounded-xl border border-slate-200 hover:bg-slate-100 transition cursor-pointer ${
                  loading ? "animate-spin" : ""
                }`}
              >
                <RefreshCw size={14} className="text-slate-500" />
              </button>
            </div>
          </div>

          <div className="overflow-x-auto flex-1">
            {loading ? (
              <div className="p-12 text-center text-xs text-slate-400 font-bold">
                กำลังดึงข้อมูลจากระบบ...
              </div>
            ) : filteredTargets.length === 0 ? (
              <div className="p-12 text-center text-xs text-slate-400 font-bold">
                {searchTerm
                  ? "ไม่พบข้อมูลเป้าหมายที่ค้นหา"
                  : "ยังไม่มีการกำหนด Target ในระบบ"}
              </div>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 font-black uppercase tracking-wider border-b border-slate-100">
                  <tr>
                    <th className="p-3 font-bold">ขอบเขต / ธีมโปรโมชั่น</th>
                    <th className="p-3 font-bold text-center">ประเภทเกณฑ์</th>
                    <th className="p-3 font-bold text-center">
                      เป้าหมาย (ชุด)
                    </th>
                    <th className="p-3 font-bold text-center">
                      ราคาต่อหน่วย (฿)
                    </th>
                    <th className="p-3 font-bold text-right">เป้ารวม (บาท)</th>
                    <th className="p-3 font-bold text-center">การจัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                  {filteredTargets.map((item) => {
                    const rowPromotion = promotions.find(
                      (promotion) =>
                        String(promotion.id) === String(item.promotion_id),
                    );
                    const rowRuleAccountName =
                      resolveTargetAccountRuleName(
                        rowPromotion,
                        item.scope_type,
                        item.scope_value || item.store_code,
                        masterStores,
                      );
                    const rowPeriod =
                      item.calculation_period ||
                      promotions.find(
                        (promotion) =>
                          String(promotion.id) === String(item.promotion_id),
                      )?.calculation_period ||
                      "DAILY";

                    const targetValues: number[] =
                      Array.isArray(item.product_targets) &&
                      item.product_targets.length > 0
                        ? item.product_targets.map((row: any) =>
                            Number(row.target || 0),
                          )
                        : Array.from({ length: 10 }, (_, index) => {
                            const target = item[`target${index + 1}`];
                            if (
                              target !== null &&
                              target !== undefined &&
                              target !== ""
                            ) {
                              return Number(target);
                            }
                            const legacyTargets = [
                              item.target_green90,
                              item.target_blue90,
                              item.target_orange100,
                            ];
                            return Number(legacyTargets[index] || 0);
                          });
                    const priceValues: number[] =
                      Array.isArray(item.product_targets) &&
                      item.product_targets.length > 0
                        ? item.product_targets.map((row: any) =>
                            Number(row.price || 0),
                          )
                        : Array.from({ length: 10 }, (_, index) => {
                            const price = item[`price${index + 1}`];
                            if (
                              price !== null &&
                              price !== undefined &&
                              price !== ""
                            ) {
                              return Number(price);
                            }
                            const legacyPrices = [
                              item.price_green90,
                              item.price_blue90,
                              item.price_orange100,
                            ];
                            return Number(legacyPrices[index] || 0);
                          });
                    const rowCalculatedRevenue = targetValues.reduce(
                      (total, target, index) =>
                        total + target * priceValues[index],
                      0,
                    );

                    return (
                      <tr
                        key={item.id}
                        className="hover:bg-slate-50/60 transition"
                      >
                        <td className="p-3">
                          <span className="font-bold text-slate-800 block">
                            {item.scope_label || item.store_name}
                          </span>
                          <span className="font-mono text-[10px] text-slate-400 block">
                            {item.scope_type === "EMPLOYEE"
                              ? "ขอบเขต: รายบุคคล"
                              : item.scope_type === "ACCOUNT"
                                ? `Account: ${item.scope_value}`
                                : `รหัสสาขา: ${item.scope_value || item.store_code}`}
                          </span>
                          {item.promotion_name && (
                            <span className="inline-block mt-1 text-[10px] bg-purple-50 text-purple-700 px-2 py-0.5 rounded font-bold border border-purple-200">
                              🏷️ {item.promotion_name}
                            </span>
                          )}
                          <span className="mt-1 block text-[10px] font-bold text-slate-500">
                            Target{" "}
                            {rowPeriod === "MONTHLY"
                              ? "รายเดือน (เต็มเดือน)"
                              : "รายวัน"}
                          </span>
                        </td>
                        <td className="p-3 text-center">
                          <span
                            className="text-[10px] font-extrabold px-2 py-0.5 rounded-full border bg-indigo-50 text-indigo-700 border-indigo-200"
                          >
                            {rowRuleAccountName
                              ? `${rowRuleAccountName} Rule`
                              : "ไม่ระบุ Account"}
                          </span>
                        </td>
                        <td className="p-3 text-center font-mono font-bold text-slate-700">
                          {targetValues.join(" / ")} แพ็ค
                        </td>
                        <td className="p-3 text-center font-mono text-[11px] text-slate-500">
                          {priceValues.join(" / ")} ฿
                        </td>
                        <td className="p-3 text-right font-mono font-black text-emerald-600 text-sm">
                          {rowCalculatedRevenue.toLocaleString()} ฿
                        </td>
                        <td className="p-3 text-center">
                          <div className="flex items-center justify-center gap-1">
                            <button
                              onClick={() => handleEditClick(item)}
                              className="p-1.5 bg-amber-50 text-amber-700 border border-amber-200 rounded-lg hover:bg-amber-100 font-bold transition cursor-pointer"
                              title="แก้ไขเป้าและสินค้า"
                            >
                              <Edit3 size={12} />
                            </button>
                            <CampaignRevisionHistoryButton
                              entityType="PERFORMANCE_TARGET"
                              entityId={item.id}
                            />
                            <button
                              onClick={() =>
                                handleDeleteClick(
                                  item.id,
                                  item.scope_label || item.store_name,
                                )
                              }
                              className="p-1.5 bg-rose-50 text-rose-700 border border-rose-200 rounded-lg hover:bg-rose-100 font-bold transition cursor-pointer"
                              title="ลบเป้า"
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
