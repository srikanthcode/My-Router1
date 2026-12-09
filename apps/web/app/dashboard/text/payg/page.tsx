import { redirect } from "next/navigation";

export default function TextPaygRedirectPage() {
  redirect("/dashboard/wallet");
}
