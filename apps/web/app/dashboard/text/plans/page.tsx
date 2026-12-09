import { redirect } from "next/navigation";

export default function TextPlansRedirectPage() {
  redirect("/dashboard/subscriptions");
}
