# Nexus 4.0

![Nexus desktop dashboard and mobile job shortlist with sample data](docs/media/cover.png)

**A single-user workspace for freelancers.** Nexus brings job discovery, proposal writing, project delivery and earnings into one workflow across a Windows desktop app, a Telegram bot and two Mini Apps.

[Try the demo](#try-the-demo) · [Architecture](docs/architecture.md) · [Run locally](#run-locally) · [Русский](docs/ru.md)

## One job, end to end

Imagine finding a landing page brief with a promising budget but no billing unit. A high match score alone is a poor reason to bid.

1. **Review the listing.** Nexus groups duplicates, highlights matching skills and flags unknown location or pricing terms. Open the original before making a decision.
2. **Prepare a reply.** Compare the scope against approved GitHub projects. Draft a short or technical response, edit it and submit it yourself. Nexus never applies on your behalf.
3. **Plan the work.** Export a brief for a coding agent, split the deal into tasks and track milestones on the board.
4. **Measure the outcome.** Record hours, receipts and expenses. Compare actual hourly earnings with your original estimate.

## Try the demo

Download the repository, then open [workspace/dist/index.html](workspace/dist/index.html) locally in a browser. No login, API key or build step is required. The standalone demo uses fictional records and browser storage. Switch languages from the profile menu, bookmark a listing, change the reporting period and reload the page.

| Workspace overview | Mobile shortlist |
|:---:|:---:|
| <img src="docs/media/workspace.png" alt="Earnings chart and proposal funnel" width="720"> | <img src="docs/media/mobile.png" alt="Ranked job cards on a phone" width="190"> |

### Inside Nexus Studio

Studio combines proposal variants, negotiation notes, project handoff files and income planning. The sample below shows how the number of proposals needed changes with project value and win rate.

![Studio income planner with illustrative numbers](docs/media/studio.png)

All images show sample data. Revenue figures are illustrative.

## Explore the implementation

| Component | Where to look |
|---|---|
| Job discovery | [21 source adapters and feed validation](supabase/functions/nexus/feeds.mjs) · [Ranking](supabase/functions/nexus/rank.mjs) |
| Telegram | [Bot commands and callbacks](supabase/functions/nexus/api.mjs) · [Notification pipeline](supabase/functions/nexus/pipeline.mjs) |
| Two Mini Apps | [Quick listings](workspace/quick-base.html) · [Workspace](workspace/live.js) |
| Desktop | [Django views](Nexus/core/views.py) · [SQLite models](Nexus/core/models.py) · [Optional local AI](Nexus/core/ai.py) |
| Cross-device editing | [Desktop sync](Nexus/core/workspace51.py) · [Mobile CRM](workspace/office.js) |
| Agent handoff | [Studio](studio.js) · [Browser tests](tests/studio211.py) |

## Run locally

Use Python 3.12 in a fresh virtual environment. From the repository root, activate the environment and run the following commands.

```sh
python -m pip install -r Nexus/requirements.txt
python Nexus/manage.py migrate
python Nexus/manage.py runserver 127.0.0.1:8000 --noreload
```

Open [the local dashboard](http://127.0.0.1:8000/overview). This starts the desktop web interface with a local SQLite database. Keep it bound to loopback. The Windows shell, Ollama, cloud imports and Telegram are separate integrations.

## Verification

Run the Django suite and the Node.js checks from the repository root. Use Node.js 24 for the server scenarios.

```sh
python Nexus/manage.py test core
node tests/check.cjs
```

The RC24(1a) source review covered 168 Django tests, 31 server scenarios and two Workspace checks. Tests use fixtures for external services. They do not certify production delivery or native device support.

**Release candidate · RC24(1a)**. This source edition excludes personal data, deployment secrets, Windows installers and production infrastructure. The included bot and cloud code is for review and adaptation. Running your own hosted instance requires separate database provisioning, credentials and provider configuration. See [the deployment boundaries](docs/architecture.md).

Built by [@spqr2024](https://github.com/spqr2024) · [Forma Studio](https://github.com/spqr2024/forma-studio) · [LeadFlow](https://github.com/spqr2024/leadflow) · [Luma Store](https://github.com/spqr2024/luma-store)
