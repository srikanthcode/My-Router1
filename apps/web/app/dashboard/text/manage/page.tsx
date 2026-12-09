import { redirect } from "next/navigation";

export default function TextManageRedirectPage() {
  redirect("/dashboard/subscriptions");
}
