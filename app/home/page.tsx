import { redirect } from "next/navigation";
import PghMainHubClient from "../PghMainHubClient";
import { getUserSession } from "@/utils/auth";
import { getEmployeePreviewContextAction } from "@/app/dev/employee-preview/actions";

interface AppHomePageProps {
  searchParams: Promise<{ preview?: string; storeCode?: string }>;
}

export default async function AppHomePage({
  searchParams,
}: AppHomePageProps) {
  const user = await getUserSession();
  if (!user) redirect("/login?next=/home");

  const params = await searchParams;
  if (params.preview === "1") {
    if (
      user.role !== "dev" ||
      String(user.username || "").trim().toUpperCase() !== "CONTROLLER"
    ) {
      redirect(user.role === "admin" ? "/admin" : "/");
    }
    const preview = await getEmployeePreviewContextAction(
      params.storeCode || "",
    );
    if (!preview.success) redirect("/dev/employee-preview");
    return (
      <PghMainHubClient
        user={preview.store.employee}
        previewMode
        previewStore={preview.store}
      />
    );
  }

  if (user.role === "dev") redirect("/dev");
  if (user.role === "admin") redirect("/admin");
  if (
    String(user.company_tag || "")
      .trim()
      .toUpperCase() === "CUSTOMER"
  )
    redirect("/customer-portal");
  const employeeUser =
    user.role === "staff"
      ? { ...user, role: "staff" as const }
      : user.role === "koe"
        ? { ...user, role: "koe" as const }
        : null;
  if (!employeeUser) redirect("/");
  return <PghMainHubClient user={employeeUser} />;
}
