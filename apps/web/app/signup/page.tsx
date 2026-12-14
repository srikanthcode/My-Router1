import type { Metadata } from "next";
import { AuthForm } from "@/components/AuthForm";
import { NOINDEX_ROBOTS } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Sign up",
  robots: NOINDEX_ROBOTS,
};

export default function SignupPage() {
  return <AuthForm mode="signup" />;
}