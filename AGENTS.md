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
