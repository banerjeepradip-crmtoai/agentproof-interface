import { describe, expect, it } from "vitest";
import { passwordProblem } from "@/lib/password";

describe("passwordProblem", () => {
  it("rejects short passwords", () => {
    expect(passwordProblem("abc12")).toMatch(/at least 10/);
  });
  it("requires letters and numbers", () => {
    expect(passwordProblem("onlyletters!!")).toMatch(/letters and numbers/);
    expect(passwordProblem("1234567890")).toMatch(/letters and numbers/);
  });
  it("rejects passwords containing the email name", () => {
    expect(passwordProblem("anna.svensson2026", "anna.svensson@example.com")).toMatch(/email/);
  });
  it("ignores very short email names", () => {
    expect(passwordProblem("abcdefgh1234", "ab@example.com")).toBeNull();
  });
  it("accepts a reasonable password", () => {
    expect(passwordProblem("Fjord-lake-7734", "anna@example.com")).toBeNull();
  });
});
