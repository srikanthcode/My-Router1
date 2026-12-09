import { redirect } from "next/navigation";

export default function TextReplyRedirectPage() {
  redirect("/dashboard/subscriptions");
}
