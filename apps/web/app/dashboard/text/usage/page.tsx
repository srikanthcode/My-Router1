import { redirect } from "next/navigation";

export default function TextUsageRedirectPage() {
  redirect("/dashboard/usage");
}
