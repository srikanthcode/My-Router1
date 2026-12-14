import type { Metadata } from "next";
import { AuthForm } from "@/components/AuthForm";
import { NOINDEX_ROBOTS } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Sign in",
  robots: NOINDEX_ROBOTS,
};

export default function LoginPage() {
  return <AuthForm mode="login" />;
}