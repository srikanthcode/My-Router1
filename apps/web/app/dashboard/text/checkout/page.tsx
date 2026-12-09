import { redirect } from "next/navigation";

export default function TextCheckoutRedirectPage() {
  redirect("/dashboard/wallet");
}
