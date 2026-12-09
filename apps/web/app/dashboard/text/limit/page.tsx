import { redirect } from "next/navigation";

export default function TextLimitRedirectPage() {
  redirect("/dashboard/subscriptions");
}
