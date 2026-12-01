# Countersign — Judge packet (Base44 Dev Build-Off)

**Canonical demo:** https://countersign-c93a8b96.base44.app  
**Do not use the Vercel mirror for auth** — free-plan OAuth only returns to `*.base44.app`.

## Pitch (one line)

A claim stays **gray** until a **named person** countersigns. Reject or expire — it stays fake.

## Why this showcases Base44

| Platform piece | Where it shows |
|----------------|----------------|
| Auth (Google + email) | Sign-in screen; Google primary |
| Entity `Claim` | Live wall CRUD |
| Realtime subscribe | Pending → signed updates without refresh |
| Deno function `expireUnsigned` | Toast when stale pending claims expire (also on each load) |
| Agent `countersign_bot` | “Ask bot” panel (read-only Claim help) |
| Hosting | Entire app on Base44 site |

## 60-second demo (two accounts)

1. **Account A** — Continue with Google (or email).
2. Post a claim naming **Account B’s email**. Card stays gray / muted (`pending — unsigned`).
3. Optional: **Ask reviewer link** copies `/?inbox=1&claim=…` for B.
4. **Account B** — sign in → **my inbox** (badge) → **Countersign**.
5. Wall stamps **COUNTERSIGNED** live. Reject keeps it fake. Pending older than 48h expire via function.

Constraints judges can poke:

- You cannot countersign your own claim.
- Pending expires after 48 hours (`expireUnsigned`).

## Accessibility notes

- Status uses shape + text chip (not color alone).
- Focus-visible rings on controls; form labels (including `sr-only`).
- Keyboard-operable filters, auth tabs, and claim actions.

## Dashboard

https://app.base44.com/apps/6a62f603c1dbaee5c93a8b96/editor/workspace/overview
