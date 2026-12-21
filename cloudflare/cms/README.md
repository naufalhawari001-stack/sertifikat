# Total Cloudflare migration — staged
The current production Next.js site on Vercel continues to use Sanity until a verified cutover. Never remove the old dataset or change DNS during this foundation phase.

Architecture: separate CMS D1 and registration D1, dedicated R2 Standard buckets for CMS media and private registration documents, a unified Access-protected admin. The registration Worker code is included from the closed staging branch; the CMS admin route shares its existing verified Access JWT and email allowlist. Draft editing is deliberately locked by default. The draft editor is a technical preview; full field editor, asset upload, publishing, and public delivery are not yet enabled.

## Steps
1. Supply a Sanity Viewer token, project ID and dataset as GitHub repository secrets named SANITY_READ_TOKEN, SANITY_PROJECT_ID and SANITY_DATASET. Never commit a token or share in chat.
2. Export an authenticated offline backup with documents, drafts and original assets. Sanity inventory workflow emits aggregate counts only and creates no public artifacts. Compare all types, IDs, references and file digests. Account for unknown/system document types and releases.
3. Migrate records preserving stable IDs, draft/published separation, Portable Text and all references. Copy and hash assets into a separate private CMS R2 bucket only after storage/operation budget checks. Public media must be explicitly published; registration R2 is never served publicly. Do not use original Sanity CDN as permanent media source.
4. Build field editors, media manager and explicit publish flow; connect existing Next page data layer to whitelisted CMS public queries and test compatibility of the site on Cloudflare Workers Free. Optimize for static cache, verify every current URL, SEO, and draft safety.
5. Configure admin Access, Turnstile, DNS/SSL, retention and account-wide quota guard. Never open registration with incomplete prerequisites. Freeze edits briefly, run final delta import, verify data and rollback route before switching traffic. Keep old data during rollback retention period.

Initial proposed caps: registration R2 1 GiB already enforced; CMS media 2 GiB pending inventory, combined account-wide guard must be validated before enabling writes. R2 is usage billed; no hard guarantee of zero bill. Workers and D1 stay Free.
