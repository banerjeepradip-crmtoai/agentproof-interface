import { describe, expect, it } from "vitest";
import { connectErrorMessage } from "@/components/connection-card";

describe("HubSpot connect error messages", () => {
  it("denied", () => expect(connectErrorMessage("denied")).toBe("You cancelled the connection in HubSpot."));
  it("dpa", () => expect(connectErrorMessage("dpa")).toBe("The DPA must be signed before connecting."));
  it("unknown codes fall back", () => expect(connectErrorMessage("exchange_failed")).toBe("HubSpot connection failed. Please try again."));
});
