# AgentProof Interface

Build the FRONT-END SHELL ONLY for "AgentProof", an internal delivery tool + client portal for InsightBridge Consulting's CRM AI-readiness service (HubSpot and Zoho). It scores CRM data quality so the CRM's built-in AI agents work, then monitors it monthly.

IMPORTANT BACKEND RULE: Do NOT enable Lovable Cloud and do NOT create any database, auth backend or edge functions. I will connect my own existing EU Supabase project in the next step. For now use static placeholder data only, and no Supabase client.

Stack: React + TypeScript + Tailwind + shadcn/ui.

Build:
1. Sign-in page (UI only, not wired yet): email + password, plus "Email me a magic link". No sign-up form and no "create account" link — users are invited.
2. Consultant layout: top bar (AgentProof logo mark, workspace switcher, account menu with Sign out) and a left nav: Workspaces, Readiness dashboard, Issues, Agent readiness, Fix workbench, Test harness, Monitor, Compliance pack, Reports. Items after "Issues" show a placeholder page "Coming in a later milestone". On phones the left nav stacks above the content.
3. Client portal layout at /portal/:workspaceId: a dark top bar with the client's name and "CRM readiness · by InsightBridge Consulting"; nav: Overview, Approvals, Reports, Compliance pack, Connection. Placeholder content for each.
4. Routes: /login, /workspaces, /w/:id, /w/:id/issues/:checkResultId, /portal/:workspaceId and the placeholder pages. Add a temporary dev switch on /login ("Preview as consultant" / "Preview as client") so I can view both layouts until auth is wired.

LOOK
- Calm operations tool: off-white background #F4F5F2, white cards with 1px #DDE1DC borders, 12px radius, ink #16201D, muted text #4F5B57, accent teal #0E6B58.
- Fonts: Public Sans (UI), JetBrains Mono (IDs and numbers in tables).
- Severity chips: high #FBE4E1/#9B2317, medium #FBEFD9/#7A4204, low #E8ECF2/#34425E.
- Accessible: real buttons and links, labels on inputs, 44px touch targets, 4.5:1 text contrast.

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/da4bd996-c7d5-4606-8cc6-0a403fc8fc64).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
