import { redirect } from "next/navigation";
import { getUserSession } from "@/utils/auth";
import EmployeePreviewSelector from "./EmployeePreviewSelector";

export default async function EmployeePreviewPage() {
  const session = await getUserSession();
  if (
    session?.role !== "dev" ||
    String(session.username || "").trim().toUpperCase() !== "CONTROLLER"
  ) {
    redirect("/dev");
  }
  return <EmployeePreviewSelector />;
}
