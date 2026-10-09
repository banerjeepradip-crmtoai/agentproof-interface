// Password rules for AgentProof accounts (checked in the browser; Supabase Auth enforces its own minimum too).
export const MIN_LENGTH = 10;

/** Returns a problem with the password, or null when it is acceptable. */
export function passwordProblem(password: string, email?: string | null): string | null {
  if (password.length < MIN_LENGTH) return `Use at least ${MIN_LENGTH} characters.`;
  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) return "Use both letters and numbers.";
  const name = email?.split("@")[0]?.toLowerCase() ?? "";
  if (name.length >= 4 && password.toLowerCase().includes(name)) {
    return "Don't use your email address in the password.";
  }
  return null;
}
