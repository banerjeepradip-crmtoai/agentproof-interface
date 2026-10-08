import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { ChevronDown, LogOut, User } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import type { Enums } from "@/lib/database.types";
type Severity = Enums<"severity">;
import { useAuth } from "@/lib/auth";
import { crmLabel, workspacesQuery } from "@/lib/workspaces";

export function LogoMark({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2 font-semibold tracking-tight", className)}>
      <svg viewBox="0 0 24 24" className="h-7 w-7" aria-hidden="true">
        <rect width="24" height="24" rx="6" className="fill-primary" />
        <path d="M6.5 12.5l3.5 3.5 7.5-8" className="stroke-primary-foreground" strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      AgentProof
    </span>
  );
}

export function SeverityChip({ severity }: { severity: Severity }) {
  const cls = {
    high: "bg-sev-high-bg text-sev-high-fg",
    medium: "bg-sev-medium-bg text-sev-medium-fg",
    low: "bg-sev-low-bg text-sev-low-fg",
  }[severity];
  return (
    <span className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize", cls)}>
      {severity}
    </span>
  );
}

export function Panel({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={cn("rounded-xl border border-border bg-card p-5", className)}>{children}</section>;
}

export function PageHeader({ title, description }: { title: string; description?: string }) {
  return (
    <header className="mb-6">
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
    </header>
  );
}

export function ComingSoon({ title }: { title: string }) {
  return (
    <>
      <PageHeader title={title} />
      <Panel className="py-16 text-center">
        <p className="text-base font-medium">Coming in a later milestone</p>
        <p className="mt-1 text-sm text-muted-foreground">This area is part of the planned roadmap.</p>
      </Panel>
    </>
  );
}

export function WorkspaceSwitcher({ currentId }: { currentId?: string | undefined }) {
  const { data: workspaces = [] } = useQuery(workspacesQuery);
  const current = workspaces.find((w) => w.id === currentId);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" className="max-w-[16rem] justify-between">
          <span className="truncate">{current?.client_name ?? "Select workspace"}</span>
          <ChevronDown aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64">
        <DropdownMenuLabel>Workspaces</DropdownMenuLabel>
        {workspaces.length === 0 && <p className="px-2 py-2 text-sm text-muted-foreground">No workspaces yet</p>}
        {workspaces.map((w) => (
          <DropdownMenuItem key={w.id} asChild className="min-h-11">
            <Link to="/w/$id" params={{ id: w.id }}>
              <span className="flex-1 truncate">{w.client_name}</span>
              <span className="text-xs text-muted-foreground">{crmLabel(w.crm_type)}</span>
            </Link>
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild className="min-h-11">
          <Link to="/workspaces">All workspaces</Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function AccountMenu({ variant = "default" }: { variant?: "default" | "portal" }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user, profile, signOut } = useAuth();
  const handleSignOut = async () => {
    await queryClient.cancelQueries();
    queryClient.clear();
    await signOut();
    navigate({ to: "/login", replace: true });
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Account menu"
          className={variant === "portal" ? "text-portal-bar-foreground hover:bg-portal-bar-foreground/10 hover:text-portal-bar-foreground" : ""}
        >
          <User aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel className="font-normal">
          <span className="block text-sm font-medium">{profile?.full_name ?? "Signed in"}</span>
          <span className="block truncate text-xs text-muted-foreground">{user?.email}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem className="min-h-11" onSelect={() => void handleSignOut()}>
          <LogOut aria-hidden="true" /> Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
