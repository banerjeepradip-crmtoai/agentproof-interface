import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { getSupabase } from "@/integrations/supabase/client";
import type { Enums } from "@/lib/database.types";
import { useAuth } from "@/lib/auth";
import { PLANS } from "@/lib/workspaces";

export function NewWorkspaceDialog() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [clientName, setClientName] = useState("");
  const [country, setCountry] = useState("");
  const [crm, setCrm] = useState<Enums<"crm_type">>("hubspot");
  const [plan, setPlan] = useState<Enums<"workspace_plan">>("snapshot");
  const [region, setRegion] = useState("EU");
  const [error, setError] = useState("");

  const reset = () => {
    setClientName(""); setCountry(""); setCrm("hubspot"); setPlan("snapshot"); setRegion("EU"); setError("");
  };

  const create = useMutation({
    mutationFn: async () => {
      const { error } = await getSupabase().from("workspace").insert({
        client_name: clientName.trim(),
        country: country.trim() || null,
        crm_type: crm,
        plan,
        data_region: region.trim() || "EU",
        created_by: user!.id,
      });
      if (error) throw new Error(error.code === "42501" ? "You don't have permission to create workspaces." : "Could not create the workspace.");
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["workspaces"] });
      toast.success("Workspace created");
      setOpen(false);
      reset();
    },
    onError: (e: Error) => setError(e.message),
  });

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError("");
    if (!clientName.trim()) return setError("Client name is required.");
    create.mutate();
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) reset(); }}>
      <DialogTrigger asChild>
        <Button><Plus aria-hidden="true" /> New workspace</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New workspace</DialogTitle>
          <DialogDescription>Add a client CRM to assess.</DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          <div className="space-y-2">
            <Label htmlFor="nw-name">Client name</Label>
            <Input id="nw-name" className="h-11" required value={clientName} onChange={(e) => setClientName(e.target.value)} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="nw-country">Country</Label>
              <Input id="nw-country" className="h-11" value={country} onChange={(e) => setCountry(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="nw-region">Data region</Label>
              <Input id="nw-region" className="h-11" value={region} onChange={(e) => setRegion(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="nw-crm">CRM</Label>
              <Select value={crm} onValueChange={(v) => setCrm(v as Enums<"crm_type">)}>
                <SelectTrigger id="nw-crm" className="h-11"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="hubspot">HubSpot</SelectItem>
                  <SelectItem value="zoho">Zoho</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="nw-plan">Plan</Label>
              <Select value={plan} onValueChange={(v) => setPlan(v as Enums<"workspace_plan">)}>
                <SelectTrigger id="nw-plan" className="h-11 capitalize"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {PLANS.map((p) => <SelectItem key={p} value={p} className="capitalize">{p}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
          {error && <p role="alert" className="rounded-lg bg-sev-high-bg px-3 py-2 text-sm text-sev-high-fg">{error}</p>}
          <DialogFooter>
            <Button type="submit" disabled={create.isPending}>{create.isPending ? "Creating…" : "Create workspace"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
