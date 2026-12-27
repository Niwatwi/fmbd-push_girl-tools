"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Eye, Store } from "lucide-react";
import {
  getEmployeePreviewOptionsAction,
  type EmployeePreviewStore,
} from "./actions";

export default function EmployeePreviewSelector() {
  const router = useRouter();
  const [accounts, setAccounts] = useState<string[]>([]);
  const [stores, setStores] = useState<EmployeePreviewStore[]>([]);
  const [account, setAccount] = useState("");
  const [storeCode, setStoreCode] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    getEmployeePreviewOptionsAction()
      .then((result) => {
        if (!active) return;
        if (!result.success) {
          setError(result.message);
          return;
        }
        setAccounts(result.accounts);
        setStores(result.stores);
        setAccount(result.accounts[0] || "");
        setStoreCode(
          result.stores.find((store) => store.account === result.accounts[0])
            ?.store_code || "",
        );
      })
      .catch((loadError) => {
        if (active) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "ไม่สามารถโหลดรายชื่อ Account และสาขาได้",
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const accountStores = useMemo(
    () => stores.filter((store) => store.account === account),
    [stores, account],
  );
  const selectedStore = accountStores.find(
    (store) => store.store_code === storeCode,
  );

  const selectAccount = (nextAccount: string) => {
    setAccount(nextAccount);
    setStoreCode(
      stores.find((store) => store.account === nextAccount)?.store_code || "",
    );
  };

  const openPreview = () => {
    if (!selectedStore) return;
    router.push(
      `/home?preview=1&storeCode=${encodeURIComponent(selectedStore.store_code)}`,
    );
  };

  return (
    <main className="min-h-screen bg-slate-100 px-4 py-8 text-slate-800">
      <div className="mx-auto max-w-2xl space-y-5">
        <button
          type="button"
          onClick={() => router.push("/dev")}
          className="inline-flex items-center gap-2 text-sm font-bold text-slate-600 hover:text-blue-700"
        >
          <ArrowLeft size={16} /> กลับหน้า Developer
        </button>

        <section className="rounded-2xl border border-blue-200 bg-blue-50 p-5">
          <h1 className="flex items-center gap-2 text-lg font-black text-blue-950">
            <Eye size={20} /> Preview หน้าเว็บพนักงาน
          </h1>
          <p className="mt-2 text-sm leading-6 text-blue-900">
            เลือก Account และสาขาเพื่อดูหน้าจอในมุมมองพนักงานที่ผูกกับร้านนั้น
            โหมด Preview ไม่บันทึก Check-in, รายงาน หรือการเปลี่ยนแปลงใดลงระบบจริง
          </p>
        </section>

        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          {loading ? (
            <p className="text-sm font-bold text-slate-500">
              กำลังโหลด Account และสาขา...
            </p>
          ) : error ? (
            <p role="alert" className="text-sm font-bold text-rose-700">
              {error}
            </p>
          ) : (
            <>
              <label className="block text-sm font-bold">
                Account
                <select
                  value={account}
                  onChange={(event) => selectAccount(event.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"
                >
                  {accounts.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-sm font-bold">
                <span className="flex items-center gap-1.5">
                  <Store size={15} /> ร้านค้า / สาขา
                </span>
                <select
                  value={storeCode}
                  onChange={(event) => setStoreCode(event.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"
                >
                  {accountStores.map((store) => (
                    <option key={store.store_code} value={store.store_code}>
                      {store.store_name}
                    </option>
                  ))}
                </select>
              </label>

              {selectedStore && (
                <p className="text-xs text-slate-500">
                  แสดงเป็นพนักงาน:{" "}
                  <span className="font-bold text-slate-700">
                    {selectedStore.employee.display_name ||
                      selectedStore.employee.username}
                  </span>
                </p>
              )}

              {!stores.length && (
                <p className="text-sm text-amber-700">
                  ยังไม่พบสาขาที่มีพนักงานผูกบัญชีไว้
                </p>
              )}

              <button
                type="button"
                disabled={!selectedStore}
                onClick={openPreview}
                className="w-full rounded-xl bg-blue-800 px-4 py-3 text-sm font-black text-white hover:bg-blue-900 disabled:cursor-not-allowed disabled:opacity-50"
              >
                เปิดหน้าเว็บพนักงาน
              </button>
            </>
          )}
        </section>
      </div>
    </main>
  );
}
