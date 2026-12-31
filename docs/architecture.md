# How Nexus moves data

The desktop owns the working CRM. The hosted service can discover jobs and queue notifications while the laptop is off. A mobile edit waits for the desktop to process it.

```mermaid
flowchart TD
  A[RSS and API feeds] --> B[Supabase Edge Function]
  B <--> C[(PostgreSQL)]
  B --> D[Telegram bot]
  D --> E[Quick listings]
  D --> F[Workspace]
  E <--> G[Cloudflare Worker]
  F <--> G
  G <--> B
  B <-->|Opt-in sync| H[Django desktop]
  H <--> I[(Local SQLite)]
  H --> J[Optional Ollama]
```

## Decisions and trade-offs

- **Selection before delivery.** [Feed adapters](../supabase/functions/nexus/feeds.mjs) validate links and normalize records. A configured adapter may return an empty feed or require separate access. The number of adapters is not a promise of live coverage.
- **Two mobile surfaces.** Quick listings is for triage and drafting. Workspace adds project planning, client records and finance. Both use a Telegram session for live access.
- **Explicit sharing.** [Snapshot logic](../Nexus/core/workspace51.py) includes revision information with editable records. Check for rejected edits before retrying. Review [the sync scenarios](../tests/sync.py) for offline handling and conflicting changes.
- **Manual proposals.** Scores and time estimates guide a human decision. Check geography, payment terms and link policies before submitting. Only use projects you have permission to share.

## Deployment boundaries

This is a single-user source snapshot. The standalone demo is independent of the hosted app. The local Django server is intended for development on loopback.

Production endpoints have been replaced with placeholders. The server requires a provisioned PostgreSQL schema and runtime role, an Edge Function, scheduled imports, a Telegram bot and webhook, and a Worker serving the Mini Apps. The complete provisioning history and production data are excluded. Do not deploy this tree unchanged.

For a separate deployment, review the environment inputs in [index.ts](../supabase/functions/nexus/index.ts), the webhook destination check in [pipeline.mjs](../supabase/functions/nexus/pipeline.mjs), the Mini App URLs in [api.mjs](../supabase/functions/nexus/api.mjs) and the Worker template. Replace the sample GitHub owner and repository allowlist before use. Keep credentials out of client code and Git history.

Edit the Mini App sources under `workspace/` and the shared `studio.js`. Run `python workspace/build.py` to regenerate the embedded pages and Worker. The static Workspace demo is a design fixture and does not include every live feature.
