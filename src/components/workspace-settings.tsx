import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { CalendarIcon, Settings, X } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { getSupabase } from "@/integrations/supabase/client";
import { invokeFn } from "@/integrations/supabase/invoke";
import type { Enums } from "@/lib/database.types";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";
import {
  PLANS,
  ROLE_LABEL,
  STATUSES,
  dateToUtcMidnightIso,
  membersQuery,
  utcIsoToLocalDate,
  workspaceQuery,
} from "@/lib/workspaces";

export function WorkspaceSettingsButton({ workspaceId, label = "Settings" }: { workspaceId: string; label?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="outline" onClick={(e) => e.stopPropagation()}>
          <Settings aria-hidden="true" /> {label}
        </Button>
      </SheetTrigger>
      <SheetContent className="w-full overflow-y-auto sm:max-w-lg" onClick={(e) => e.stopPropagation()}>
        {open && <SettingsBody workspaceId={workspaceId} />}
      </SheetContent>
    </Sheet>
  );
}

function SettingsBody({ workspaceId }: { workspaceId: string }) {
  const qc = useQueryClient();
  const { data: ws, isPending } = useQuery(workspaceQuery(workspaceId));
  const [name, setName] = useState("");
  const [country, setCountry] = useState("");
  const [plan, setPlan] = useState<Enums<"workspace_plan">>("snapshot");
  const [status, setStatus] = useState<Enums<"workspace_status">>("active");
  const [dpa, setDpa] = useState<Date | undefined>();
  const [error, setError] = useState("");

  useEffect(() => {
    if (!ws) return;
    setName(ws.client_name);
    setCountry(ws.country ?? "");
    setPlan(ws.plan);
    setStatus(ws.status);
    setDpa(ws.dpa_signed_at ? utcIsoToLocalDate(ws.dpa_signed_at) : undefined);
  }, [ws]);

  const save = useMutation({
    mutationFn: async () => {
      const { error } = await getSupabase()
        .from("workspace")
        .update({
          client_name: name.trim(),
          country: country.trim() || null,
          plan,
          status,
          dpa_signed_at: dpa ? dateToUtcMidnightIso(dpa) : null,
        })
        .eq("id", workspaceId);
      if (error) throw new Error("Could not save changes.");
    },
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["workspaces"] }),
        qc.invalidateQueries({ queryKey: ["workspace", workspaceId] }),
      ]);
      toast.success("Workspace saved");
    },
    onError: (e: Error) => setError(e.message),
  });

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError("");
    if (!name.trim()) return setError("Client name is required.");
    save.mutate();
  };

  if (isPending) return <p role="status" className="p-2 text-sm text-muted-foreground">Loading…</p>;
  if (!ws) return <p role="alert" className="p-2 text-sm text-destructive">Workspace not found.</p>;

  return (
    <>
      <SheetHeader>
        <SheetTitle>Workspace settings</SheetTitle>
        <SheetDescription>{ws.client_name}</SheetDescription>
      </SheetHeader>

      <form onSubmit={onSubmit} className="mt-6 space-y-4" noValidate>
        <div className="space-y-2">
          <Label htmlFor="ws-name">Client name</Label>
          <Input id="ws-name" className="h-11" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="ws-country">Country</Label>
          <Input id="ws-country" className="h-11" value={country} onChange={(e) => setCountry(e.target.value)} />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label htmlFor="ws-plan">Plan</Label>
            <Select value={plan} onValueChange={(v) => setPlan(v as Enums<"workspace_plan">)}>
              <SelectTrigger id="ws-plan" className="h-11 capitalize"><SelectValue /></SelectTrigger>
              <SelectContent>{PLANS.map((p) => <SelectItem key={p} value={p} className="capitalize">{p}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="ws-status">Status</Label>
            <Select value={status} onValueChange={(v) => setStatus(v as Enums<"workspace_status">)}>
              <SelectTrigger id="ws-status" className="h-11 capitalize"><SelectValue /></SelectTrigger>
              <SelectContent>{STATUSES.map((s) => <SelectItem key={s} value={s} className="capitalize">{s}</SelectItem>)}</SelectContent>
            </Select>
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="ws-dpa">DPA signed on</Label>
          <div className="flex gap-2">
            <Popover>
              <PopoverTrigger asChild>
                <Button id="ws-dpa" type="button" variant="outline" className={cn("flex-1 justify-start font-normal", !dpa && "text-muted-foreground")}>
                  <CalendarIcon aria-hidden="true" />
                  {dpa ? <span className="font-mono">{format(dpa, "yyyy-MM-dd")}</span> : "Not signed"}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <Calendar mode="single" selected={dpa} onSelect={setDpa} initialFocus className="pointer-events-auto p-3" />
              </PopoverContent>
            </Popover>
            {dpa && (
              <Button type="button" variant="ghost" size="icon" aria-label="Clear DPA date" onClick={() => setDpa(undefined)}>
                <X aria-hidden="true" />
              </Button>
            )}
          </div>
        </div>
        {error && <p role="alert" className="rounded-lg bg-sev-high-bg px-3 py-2 text-sm text-sev-high-fg">{error}</p>}
        <Button type="submit" className="w-full" disabled={save.isPending}>{save.isPending ? "Saving…" : "Save changes"}</Button>
      </form>

      <PrivacySection workspaceId={workspaceId} storeIds={ws.store_sample_ids} retention={ws.sample_id_retention_days} />
      <Members workspaceId={workspaceId} />
      <InviteForm workspaceId={workspaceId} />
    </>
  );
}

function Members({ workspaceId }: { workspaceId: string }) {
  const qc = useQueryClient();
  const { profile } = useAuth();
  const q = useQuery(membersQuery(workspaceId));
  const remove = useMutation({
    mutationFn: async (userId: string) => {
      const { error } = await getSupabase().from("workspace_member").delete().eq("workspace_id", workspaceId).eq("user_id", userId);
      if (error) throw new Error("Could not remove member.");
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["members", workspaceId] });
      toast.success("Member removed");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <section className="mt-8 border-t border-border pt-6" aria-labelledby="members-h">
      <h3 id="members-h" className="font-semibold">Members</h3>
      {q.isPending ? (
        <p role="status" className="mt-2 text-sm text-muted-foreground">Loading…</p>
      ) : q.error ? (
        <p role="alert" className="mt-2 text-sm text-destructive">{q.error.message}</p>
      ) : q.data.length === 0 ? (
        <p className="mt-2 text-sm text-muted-foreground">No client users yet.</p>
      ) : (
        <ul className="mt-2 divide-y divide-border">
          {q.data.map((m) => (
            <li key={m.user_id} className="flex min-h-11 items-center gap-3 py-2">
              <div className="min-w-0 flex-1">
                {m.full_name ? (
                  <p className="truncate text-sm font-medium">{m.full_name}</p>
                ) : (
                  <p className="font-mono text-sm" title={m.user_id}>{m.user_id.slice(0, 8)}…</p>
                )}
                <p className="text-xs text-muted-foreground">{ROLE_LABEL[m.role]}</p>
              </div>
              {profile?.is_consultant && (
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button variant="ghost" size="sm" className="h-11">Remove</Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Remove this member?</AlertDialogTitle>
                      <AlertDialogDescription>They will lose access to this workspace's portal.</AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Cancel</AlertDialogCancel>
                      <AlertDialogAction onClick={() => remove.mutate(m.user_id)}>Remove</AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

async function readFunctionError(err: unknown): Promise<string> {
  const ctx = (err as { context?: unknown })?.context;
  if (ctx instanceof Response) {
    try {
      const body = (await ctx.json()) as { error?: string };
      if (body?.error) return body.error;
    } catch {
      /* ignore */
    }
  }
  return "Could not send the invite.";
}

function InviteForm({ workspaceId }: { workspaceId: string }) {
  const qc = useQueryClient();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Enums<"member_role">>("client_viewer");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const invite = useMutation({
    mutationFn: async () => {
      const { data, error } = await invokeFn("invite-member", { workspace_id: workspaceId, email: email.trim(), role });
      if (error) throw new Error(await readFunctionError(error));
      if (data && typeof data === "object" && "error" in data) throw new Error(String(data.error));
    },
    onSuccess: () => {
      setMsg({ ok: true, text: "Invite sent." });
      setEmail("");
      qc.invalidateQueries({ queryKey: ["members", workspaceId] });
    },
    onError: (e: Error) => setMsg({ ok: false, text: e.message }),
  });

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    setMsg(null);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setMsg({ ok: false, text: "Enter a valid email address." });
    invite.mutate();
  };

  return (
    <section className="mt-8 border-t border-border pt-6" aria-labelledby="invite-h">
      <h3 id="invite-h" className="font-semibold">Invite client user</h3>
      <form onSubmit={onSubmit} className="mt-3 space-y-3" noValidate>
        <div className="space-y-2">
          <Label htmlFor="inv-email">Email</Label>
          <Input id="inv-email" type="email" autoComplete="off" className="h-11" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="inv-role">Role</Label>
          <Select value={role} onValueChange={(v) => setRole(v as Enums<"member_role">)}>
            <SelectTrigger id="inv-role" className="h-11"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="client_admin">Client admin</SelectItem>
              <SelectItem value="client_viewer">Client viewer</SelectItem>
            </SelectContent>
          </Select>
        </div>
        {msg && (
          <p role={msg.ok ? "status" : "alert"} className={cn("rounded-lg px-3 py-2 text-sm", msg.ok ? "bg-accent text-accent-foreground" : "bg-sev-high-bg text-sev-high-fg")}>
            {msg.text}
          </p>
        )}
        <Button type="submit" variant="outline" className="w-full" disabled={invite.isPending}>
          {invite.isPending ? "Sending…" : "Send invite"}
        </Button>
      </form>
    </section>
  );
}

function PrivacySection({ workspaceId, storeIds, retention }: { workspaceId: string; storeIds: boolean; retention: number }) {
  const qc = useQueryClient();
  const { profile } = useAuth();
  const [days, setDays] = useState(String(retention ?? 180));
  const [confirmOff, setConfirmOff] = useState(false);
  const [err, setErr] = useState("");
  useEffect(() => setDays(String(retention ?? 180)), [retention]);

  const update = useMutation({
    mutationFn: async (patch: { store_sample_ids?: boolean; sample_id_retention_days?: number }) => {
      const { error } = await getSupabase().from("workspace").update(patch).eq("id", workspaceId);
      if (error) throw new Error("Could not save privacy settings.");
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["workspace", workspaceId] });
      toast.success("Privacy settings saved");
    },
    onError: (e: Error) => setErr(e.message),
  });

  if (!profile?.is_consultant) return null;

  const saveDays = (e: FormEvent) => {
    e.preventDefault();
    setErr("");
    const n = Number(days);
    if (!Number.isInteger(n) || n < 1 || n > 3650) return setErr("Enter a whole number of days between 1 and 3650.");
    update.mutate({ sample_id_retention_days: n });
  };

  return (
    <section className="mt-8 border-t border-border pt-6" aria-labelledby="privacy-h">
      <h3 id="privacy-h" className="font-semibold">Privacy</h3>
      <div className="mt-3 flex items-start gap-3">
        <Switch
          id="store-ids"
          className="mt-1"
          checked={storeIds}
          disabled={update.isPending}
          onCheckedChange={(on) => (on ? update.mutate({ store_sample_ids: true }) : setConfirmOff(true))}
          aria-describedby="store-ids-help"
        />
        <div>
          <Label htmlFor="store-ids">Store example record IDs</Label>
          <p id="store-ids-help" className="mt-1 text-sm text-muted-foreground">
            Off = only counts and scores are stored. Turning this off also deletes the IDs already stored.
          </p>
        </div>
      </div>
      <form onSubmit={saveDays} className="mt-4 flex items-end gap-2" noValidate>
        <div className="flex-1 space-y-2">
          <Label htmlFor="retention-days">Keep example IDs for N days</Label>
          <Input id="retention-days" type="number" min={1} max={3650} inputMode="numeric" className="h-11 font-mono" value={days} onChange={(e) => setDays(e.target.value)} />
        </div>
        <Button type="submit" variant="outline" className="h-11" disabled={update.isPending}>Save</Button>
      </form>
      {err && <p role="alert" className="mt-2 rounded-lg bg-sev-high-bg px-3 py-2 text-sm text-sev-high-fg">{err}</p>}

      <AlertDialog open={confirmOff} onOpenChange={setConfirmOff}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Stop storing example record IDs?</AlertDialogTitle>
            <AlertDialogDescription>
              Only counts and scores will be stored. Example record IDs already stored for this workspace will be deleted.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => update.mutate({ store_sample_ids: false })}>Turn off and delete IDs</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
