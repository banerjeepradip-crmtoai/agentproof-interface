import { describe, expect, it } from "vitest";
import { safeRedirect } from "@/lib/auth";

describe("post-login redirect", () => {
  it("keeps same-site paths", () => expect(safeRedirect("/w/abc/issues")).toBe("/w/abc/issues"));
  it("rejects other sites", () => {
    expect(safeRedirect("https://evil.example")).toBeNull();
    expect(safeRedirect("//evil.example")).toBeNull();
  });
});
