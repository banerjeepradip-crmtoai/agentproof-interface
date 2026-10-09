<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

## Architecture
- Consultant pages live under the pathless `_consultant` layout; client portal under `portal.$workspaceId`. Why: two distinct shells sharing one router.
- Backend is the user's own Supabase via a hand-written browser-only client (`getSupabase()` in src/integrations/supabase/client.ts); types live in src/lib/database.types.ts because the integrations types path is tool-protected. Never enable Lovable Cloud. Why: user owns an existing EU project.
- Auth and data loading are client-side only: guarded routes set `ssr: false` and wrap content in RequireAuth / RequireConsultant / RequirePortalAccess. Why: session lives in localStorage; RLS is the real security boundary.
- No invented numbers: scores and issues come only from the latest scan with status 'done'; show empty states when none. Why: clients must never see fake data.
- Always call Edge Functions through invokeFn (pins region eu-central-1 for GDPR).

## Backend (not edited from Lovable)
- `supabase/migrations/` and `supabase/functions/` are maintained outside Lovable and deployed by the GitHub Action `.github/workflows/supabase.yml` (dry run on push, real deploy only when started by hand). Never create, edit or delete files there from Lovable. Why: they run against live client data in Frankfurt and need review.
- Schema changes are requested as a new migration file, shown to the user before it is applied. Update `src/lib/database.types.ts` by hand to match.
- `hubspot-app/` is the HubSpot developer project (`hs project upload`); `tests/security/rls-check.mjs` is the external security test; `test-data/` holds fake CRM data only.
