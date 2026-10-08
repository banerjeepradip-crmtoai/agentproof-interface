import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { LogoMark, Panel } from "@/components/agentproof";
import { useHomeRedirect } from "@/components/home-redirect";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getSupabase } from "@/integrations/supabase/client";
import { safeRedirect, useAuth } from "@/lib/auth";

export const Route = createFileRoute("/login")({
  ssr: false,
  validateSearch: (s: Record<string, unknown>): { redirect?: string | undefined } => ({
    redirect: safeRedirect(s['redirect']) ?? undefined,
  }),
  head: () => ({
    meta: [
      { title: "Sign in — AgentProof" },
      { name: "description", content: "Sign in to AgentProof by InsightBridge Consulting." },
      { property: "og:title", content: "Sign in — AgentProof" },
      { property: "og:description", content: "Sign in to AgentProof by InsightBridge Consulting." },
    ],
  }),
  component: LoginPage,
});

function friendlyError(message: string) {
  if (/invalid login credentials/i.test(message)) return "That email and password don't match.";
  if (/email not confirmed/i.test(message)) return "Please confirm your email first.";
  if (/signups not allowed|user not found|not allowed for otp/i.test(message))
    return "We couldn't find an invited account for that email.";
  if (/rate limit|too many/i.test(message)) return "Too many attempts. Please wait a minute and try again.";
  return "Something went wrong. Please try again.";
}

function LoginPage() {
  const { redirect } = Route.useSearch();
  const { user, loading } = useAuth();
  useHomeRedirect(redirect ?? null);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState<null | "password" | "magic">(null);
  const [error, setError] = useState("");
  const [sentTo, setSentTo] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    if (!password) return setError("Enter your password, or use a magic link.");
    setBusy("password");
    const { error } = await getSupabase().auth.signInWithPassword({ email, password });
    setBusy(null);
    if (error) setError(friendlyError(error.message));
    // On success the auth listener updates state and useHomeRedirect routes the user.
  };

  const onMagic = async () => {
    setError("");
    if (!email) return setError("Enter your email first.");
    setBusy("magic");
    const { error } = await getSupabase().auth.signInWithOtp({
      email,
      options: { shouldCreateUser: false, emailRedirectTo: window.location.origin + "/" },
    });
    setBusy(null);
    if (error) setError(friendlyError(error.message));
    else setSentTo(true);
  };

  if (!loading && user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background text-sm text-muted-foreground" role="status">
        Signing you in…
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-6 bg-background px-4 py-10">
      <LogoMark className="text-xl" />
      <Panel className="w-full max-w-sm p-6">
        {sentTo ? (
          <div role="status" aria-live="polite">
            <h1 className="text-xl font-semibold">Check your email</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              If your address is invited, we've sent you a sign-in link. It expires soon, so use it shortly.
            </p>
            <Button variant="outline" className="mt-6 w-full" onClick={() => setSentTo(false)}>
              Back to sign in
            </Button>
          </div>
        ) : (
          <>
            <h1 className="text-xl font-semibold">Sign in</h1>
            <p className="mt-1 text-sm text-muted-foreground">Access is by invitation only.</p>
            <form onSubmit={onSubmit} className="mt-6 space-y-4" noValidate>
              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <Input id="email" type="email" autoComplete="email" required className="h-11" value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={!!error} aria-describedby={error ? "login-error" : undefined} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="password">Password</Label>
                <Input id="password" type="password" autoComplete="current-password" className="h-11" value={password} onChange={(e) => setPassword(e.target.value)} />
              </div>
              {error && (
                <p id="login-error" role="alert" className="rounded-lg bg-sev-high-bg px-3 py-2 text-sm text-sev-high-fg">
                  {error}
                </p>
              )}
              <Button type="submit" className="w-full" disabled={!!busy}>
                {busy === "password" ? "Signing in…" : "Sign in"}
              </Button>
              <Button type="button" variant="outline" className="w-full" disabled={!!busy} onClick={onMagic}>
                {busy === "magic" ? "Sending…" : "Email me a magic link"}
              </Button>
            </form>
          </>
        )}
      </Panel>
      {import.meta.env.DEV && (
        <div className="w-full max-w-sm rounded-xl border border-dashed border-border p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Dev preview (temporary)</p>
          <p className="mt-1 text-xs text-muted-foreground">These pages now require sign-in.</p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Button asChild variant="secondary"><Link to="/workspaces">Preview as consultant</Link></Button>
            <Button asChild variant="secondary"><Link to="/choose-workspace">Preview as client</Link></Button>
          </div>
        </div>
      )}
    </div>
  );
}
