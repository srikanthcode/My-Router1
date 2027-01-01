"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Eye, EyeOff, TriangleAlert, ShieldCheck } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { Button, IconButton, Input, useToast } from "./ui";
import { Logo } from "./Logo";

export function validateGmail(email: string): string | null {
  const trimmed = (email || "").trim().toLowerCase();
  if (!trimmed) return "Please enter your Gmail address.";
  if (trimmed.includes("+")) {
    return "Google email aliases (+alias) are not allowed. Please enter your direct Google @gmail.com address.";
  }
  if (!trimmed.endsWith("@gmail.com")) {
    return "Only official Google Gmail accounts (@gmail.com) are allowed. Temporary or disposable emails are strictly blocked.";
  }
  const username = trimmed.slice(0, trimmed.length - "@gmail.com".length);
  const gmailRegex = /^[a-z0-9](?!.*\.\.)[a-z0-9.]{4,28}[a-z0-9]$/;
  if (!gmailRegex.test(username)) {
    return "Invalid Gmail username. Google accounts must be 6 to 30 characters (letters and numbers, e.g. username@gmail.com).";
  }
  // Strict anti-alias check: block Gmail dot-tricks (e.g. carlabro.o.ks.83.4.2@gmail.com)
  const dotCount = (username.match(/\./g) || []).length;
  if (dotCount > 2) {
    return "Aliased Gmail addresses with multiple dots or dot tricks (e.g. 'carlabro.o.ks.83.4.2@gmail.com') are not permitted. Please use your standard primary Gmail address.";
  }
  if (dotCount > 0) {
    const parts = username.split(".");
    if (parts.some((p) => p.length < 2)) {
      return "Aliased Gmail addresses with scattered dot tricks are not permitted. Please use your standard primary Gmail address.";
    }
  }
  return null;
}

export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const router = useRouter();
  const toast = useToast();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [googleHref, setGoogleHref] = useState("/api/auth/google");

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const rawNext = params.get("next") || "";
      if (rawNext.startsWith("/") && !rawNext.startsWith("//")) {
        setGoogleHref(`/api/auth/google?next=${encodeURIComponent(rawNext)}`);
      }
      const errCode = params.get("error");
      if (errCode) {
        const msgMap: Record<string, string> = {
          google_not_configured: "Google sign-in is not configured yet on this server.",
          google_cancelled: "Google sign-in was cancelled. Please try again.",
          google_state_mismatch: "Security check expired. Please click Continue with Google again.",
          google_token_failed: "Could not complete Google authentication. Please try again.",
          google_profile_failed: "Could not load your Google profile. Please try again.",
          google_email_unverified: "Your Google email address must be verified to sign in.",
          account_suspended: "This account has been suspended. Contact support.",
        };
        setError(msgMap[errCode] || "Sign-in failed. Please try again.");
      }
    } catch {
      /* ignore */
    }
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (mode === "signup") {
      const gmailError = validateGmail(email);
      if (gmailError) {
        setError(gmailError);
        return;
      }
    }

    setLoading(true);
    try {
      const cleanEmail = email.trim().toLowerCase();
      if (mode === "signup") {
        await api("/auth/register", { method: "POST", body: { email: cleanEmail, password, name: name || undefined } });
        toast.push("Account created — welcome to ProRouter!", "success");
      } else {
        await api("/auth/login", { method: "POST", body: { email: cleanEmail, password } });
        toast.push("Signed in successfully.", "success");
      }
      try {
        window.localStorage.setItem("prorouter_auth_event", JSON.stringify({ type: "login", ts: Date.now() }));
      } catch {
        /* ignore */
      }
      let nextTarget = "/dashboard";
      try {
        const rawNext = new URLSearchParams(window.location.search).get("next") || "";
        if (rawNext.startsWith("/") && !rawNext.startsWith("//")) {
          nextTarget = rawNext;
        }
      } catch {
        /* ignore */
      }
      router.push(nextTarget);
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-12">
      <div className="fade-up w-full max-w-sm">
        <div className="mb-8 flex justify-center">
          <Logo size={36} />
        </div>
        <div className="rounded-2xl border border-line bg-panel p-6 shadow-xl sm:p-7">
          <h1 className="text-lg font-semibold tracking-tight">{mode === "signup" ? "Create your account" : "Welcome back"}</h1>
          <p className="mt-1 text-[13px] text-mut">{mode === "signup" ? "One API. Every Model. Free to start." : "Sign in to your ProRouter dashboard."}</p>

          {mode === "signup" && (
            <div className="mt-4 flex items-center gap-2 rounded-lg border border-accent/20 bg-accent/5 px-3 py-2 text-xs text-mut">
              <ShieldCheck className="size-4 shrink-0 text-accent" />
              <span>Strict Security: Only verified Google Gmail accounts allowed. No temp mails or aliases.</span>
            </div>
          )}

          <div className="mt-5">
            <a
              href={googleHref}
              className="flex w-full items-center justify-center gap-2.5 rounded-lg border border-line bg-bg px-4 py-2.5 text-[13px] font-medium text-fg transition-colors hover:border-line-hi hover:bg-panel-hi"
            >
              <svg className="size-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="#4285F4" d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82Z" />
                <path fill="#34A853" d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24Z" />
                <path fill="#FBBC05" d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 0 0 0 10.76l3.98-3.09Z" />
                <path fill="#EA4335" d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96Z" />
              </svg>
              <span>Continue with Google</span>
            </a>
            <div className="my-4 flex items-center gap-3 text-[11px] uppercase tracking-wider text-mut">
              <div className="h-px flex-1 bg-line" />
              <span>or</span>
              <div className="h-px flex-1 bg-line" />
            </div>
          </div>

          <form onSubmit={submit} className="space-y-4">
            {mode === "signup" && <Input label="Name" placeholder="Your Name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />}
            <Input
              label={mode === "signup" ? "Google Gmail ID" : "Email"}
              type="email"
              placeholder="example@gmail.com"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (error) setError(null);
              }}
              required
              autoComplete="email"
              hint={mode === "signup" ? "Only official @gmail.com accounts permitted." : undefined}
            />
            <Input
              label="Password"
              type={showPassword ? "text" : "password"}
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              autoComplete={mode === "signup" ? "new-password" : "current-password"}
              hint={mode === "signup" ? "At least 8 characters with a letter and a number." : undefined}
              trailing={
                <IconButton label={showPassword ? "Hide password" : "Show password"} size="sm" type="button" onClick={() => setShowPassword((s) => !s)}>
                  {showPassword ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
                </IconButton>
              }
            />
            {error && (
              <div className="flex items-start gap-2 rounded-lg border border-bad/30 bg-bad/10 px-3 py-2.5 text-[13px] text-bad" role="alert">
                <TriangleAlert className="mt-px size-4 shrink-0" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}
            <Button type="submit" className="w-full" loading={loading}>
              {mode === "signup" ? "Create account" : "Sign in"}
            </Button>
          </form>
          <p className="mt-5 text-center text-[13px] text-mut">
            {mode === "signup" ? (
              <>
                Already have an account?{" "}
                <Link href="/login" className="text-accent hover:underline">
                  Sign in
                </Link>
              </>
            ) : (
              <>
                New to ProRouter?{" "}
                <Link href="/signup" className="text-accent hover:underline">
                  Create an account
                </Link>
              </>
            )}
          </p>
        </div>
        <p className="mt-6 text-center text-xs text-mut2">
          By continuing you agree to our{" "}
          <Link href="/terms" className="underline transition-colors duration-200 hover:text-mut">
            Terms
          </Link>{" "}
          and{" "}
          <Link href="/privacy" className="underline transition-colors duration-200 hover:text-mut">
            Privacy Policy
          </Link>
          .
        </p>
      </div>
    </div>
  );
}
