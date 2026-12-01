# countersign.

Competition entry for **Base44 Dev Build-Off** (Jul 21–28 2026).

**Pitch:** A claim stays gray until a named person countersigns. Reject or expire — it stays fake.

**Submit / demo this URL only:** https://countersign-c93a8b96.base44.app  

Judge packet: [JUDGES.md](./JUDGES.md)

**GitHub:** https://github.com/kuyacarlo/countersign  
**Dashboard:** https://app.base44.com/apps/6a62f603c1dbaee5c93a8b96/editor/workspace/overview

> Vercel mirror (if any) is not the contest entry — Base44 free OAuth only trusts `*.base44.app`.

## Stack

- React + Vite + Tailwind (pnpm)
- Base44: Google/email auth, `Claim` entity, realtime subscribe, `expireUnsigned` function, `countersign_bot` agent

## Loop

1. Sign in (Google primary; email for two-account demos)
2. Post a claim naming a reviewer email → `pending`, expires in 48h
3. Reviewer opens **my inbox** → Countersign → `signed` (or reject)
4. Live wall via entity subscribe
5. `expireUnsigned` marks overdue pending as `expired`

## Develop

```bash
pnpm install
pnpm dev
```

## Deploy (Base44 = submission host)

```bash
pnpm dlx base44 entities push
pnpm dlx base44 auth push --yes
pnpm dlx base44 agents push
pnpm dlx base44 functions deploy
pnpm build && pnpm dlx base44 site deploy --yes
```

App ID lives in `base44/.app.jsonc` (gitignored).
