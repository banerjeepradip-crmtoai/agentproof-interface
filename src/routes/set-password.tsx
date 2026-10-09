import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { LogoMark, Panel } from "@/components/agentproof";
import { FullPageLoading } from "@/components/auth-guards";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getSupabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { MIN_LENGTH, passwordProblem } from "@/lib/password";

// Landing page for invite links (?invited=1) and "Forgot password?" links. The Supabase client
// turns the token in the URL into a session; this page then lets the user choose a password.
export const Route = createFileRoute("/set-password")({
  ssr: false,
  validateSearch: (s: Record<string, unknown>): { invited?: boolean | undefined } => ({
    invited: s["invited"] === 1 || s["invited"] === "1" || undefined,
  }),
  head: () => ({
    meta: [
      { title: "Set your password — AgentProof" },
      { name: "description", content: "Choose a password for your AgentProof account." },
      { property: "og:title", content: "Set your password — AgentProof" },
      { property: "og:description", content: "Choose a password for your AgentProof account." },
    ],
  }),
  component: SetPasswordPage,
});

function friendlyError(message: string) {
  if (/different from the old|same_password/i.test(message)) return "Choose a password you haven't used before.";
  if (/weak|pwned|leaked/i.test(message)) return "That password is too weak or has appeared in a data breach. Choose another.";
  if (/rate limit|too many/i.test(message)) return "Too many attempts. Please wait a minute and try again.";
  if (/session|jwt|expired/i.test(message)) return "This link has expired. Request a new one from the sign-in page.";
  return "Could not save your password. Please try again.";
}

/** Error details Supabase puts in the URL when a link is invalid or expired (read once, on load). */
function linkErrorFromUrl(): string | null {
  if (typeof window === "undefined") return null;
  const params = new URLSearchParams(window.location.hash.replace(/^#/, "") + "&" + window.location.search.replace(/^\?/, ""));
  return params.get("error_code") ?? params.get("error");
}

function SetPasswordPage() {
  const { invited } = Route.useSearch();
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const [linkError] = useState(linkErrorFromUrl);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (loading) return <FullPageLoading />;

  if (!user) {
    return (
      <Shell>
        <h1 className="text-xl font-semibold">This link no longer works</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {linkError === "otp_expired"
            ? "The link has expired. Links are valid for a short time only."
            : "The link is invalid or has already been used."}{" "}
          On the sign-in page, enter your email and choose "Forgot password?" to get a new one, or ask
          InsightBridge Consulting to resend your invitation.
        </p>
        <Button asChild className="mt-6 w-full">
          <Link to="/login">Go to sign in</Link>
        </Button>
      </Shell>
    );
  }

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    const problem = passwordProblem(password, user.email);
    if (problem) return setError(problem);
    if (password !== confirm) return setError("The two passwords don't match.");
    setBusy(true);
    const { error } = await getSupabase().auth.updateUser({ password });
    setBusy(false);
    if (error) return setError(friendlyError(error.message));
    toast.success("Password saved");
    navigate({ to: "/", replace: true });
  };

  return (
    <Shell>
      <h1 className="text-xl font-semibold">{invited ? "Welcome to AgentProof" : "Set a new password"}</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        {invited ? "Choose a password for signing in next time." : "Choose a new password for your account."}
      </p>
      <form onSubmit={onSubmit} className="mt-6 space-y-4" noValidate>
        <div className="space-y-2">
          <Label htmlFor="new-password">New password</Label>
          <Input
            id="new-password"
            type="password"
            autoComplete="new-password"
            className="h-11"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-describedby="password-rules"
            aria-invalid={!!error}
          />
          <p id="password-rules" className="text-xs text-muted-foreground">
            At least {MIN_LENGTH} characters, with letters and numbers.
          </p>
        </div>
        <div className="space-y-2">
          <Label htmlFor="confirm-password">Repeat new password</Label>
          <Input
            id="confirm-password"
            type="password"
            autoComplete="new-password"
            className="h-11"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
          />
        </div>
        {error && (
          <p role="alert" className="rounded-lg bg-sev-high-bg px-3 py-2 text-sm text-sev-high-fg">
            {error}
          </p>
        )}
        <Button type="submit" className="w-full" disabled={busy}>
          {busy ? "Saving…" : "Save password"}
        </Button>
        {invited && (
          <Button asChild variant="ghost" className="w-full">
            <Link to="/">Skip for now (use email links to sign in)</Link>
          </Button>
        )}
      </form>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-6 bg-background px-4 py-10">
      <LogoMark className="text-xl" />
      <Panel className="w-full max-w-sm p-6">{children}</Panel>
    </div>
  );
}
