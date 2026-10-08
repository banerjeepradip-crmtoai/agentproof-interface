import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { LogoMark, Panel } from "@/components/agentproof";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { workspaces } from "@/lib/placeholder-data";

export const Route = createFileRoute("/login")({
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

function LoginPage() {
  const [note, setNote] = useState("");
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    setNote("Sign-in isn't connected yet.");
  };
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-6 bg-background px-4 py-10">
      <LogoMark className="text-xl" />
      <Panel className="w-full max-w-sm p-6">
        <h1 className="text-xl font-semibold">Sign in</h1>
        <p className="mt-1 text-sm text-muted-foreground">Access is by invitation only.</p>
        <form onSubmit={onSubmit} className="mt-6 space-y-4">
          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <Input id="email" type="email" autoComplete="email" required className="h-11" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="password">Password</Label>
            <Input id="password" type="password" autoComplete="current-password" className="h-11" />
          </div>
          <Button type="submit" className="w-full">Sign in</Button>
          <Button type="button" variant="outline" className="w-full" onClick={() => setNote("Magic links aren't connected yet.")}>
            Email me a magic link
          </Button>
          <p role="status" aria-live="polite" className="min-h-5 text-sm text-muted-foreground">{note}</p>
        </form>
      </Panel>
      <div className="w-full max-w-sm rounded-xl border border-dashed border-border p-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Dev preview (temporary)</p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Button asChild variant="secondary"><Link to="/workspaces">Preview as consultant</Link></Button>
          <Button asChild variant="secondary"><Link to="/portal/$workspaceId" params={{ workspaceId: workspaces[0].id }}>Preview as client</Link></Button>
        </div>
      </div>
    </div>
  );
}
