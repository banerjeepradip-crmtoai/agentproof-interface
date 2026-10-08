import { describe, expect, it } from "vitest";
import { formatThresholds, hubspotRecordUrl, scanTypeForPlan, subScores } from "@/lib/workspaces";

describe("readiness rules", () => {
  it("maps plan to scan type", () => {
    expect(scanTypeForPlan("snapshot")).toBe("snapshot");
    expect(scanTypeForPlan("audit")).toBe("audit");
    expect(scanTypeForPlan("sprint")).toBe("audit");
    expect(scanTypeForPlan("monitoring")).toBe("monthly");
  });
  it("sub-score is 100 × (1 − Σaffected/Σtotal) across rows", () => {
    const s = subScores([
      { check_id: "a", affected_count: 10, total_count: 100 },
      { check_id: "a", affected_count: 30, total_count: 100 },
    ]);
    expect(s["a"]).toBe(80);
  });
  it("builds HubSpot record links per object type", () => {
    expect(hubspotRecordUrl("123", "companies", "9")).toBe("https://app.hubspot.com/contacts/123/record/0-2/9");
    expect(hubspotRecordUrl("123", "tickets", "9")).toBe("https://app.hubspot.com/contacts/123/record/0-5/9");
  });
  it("renders thresholds", () => {
    expect(formatThresholds({ high: 0.95, medium: 0.98 })).toBe("High below 95% clean · Medium below 98% clean");
  });
});
