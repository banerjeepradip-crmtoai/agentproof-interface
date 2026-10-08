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
- All data comes from `src/lib/placeholder-data.ts` until the user's own Supabase is connected; do not enable Lovable Cloud. Why: user will connect an existing EU project.
