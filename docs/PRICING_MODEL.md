# Tricognita — Pricing & Plan Model

**Audience:** Customers, prospects, internal commercial decisions.
**Purpose:** Authoritative description of the plan tier structure, quota model, lifecycle thresholds, and what pricing means during pilot phase.
**Companion to:** `COMMERCIAL_READINESS.md`, `PROCUREMENT_FAQ.md`, `TELEMETRY_GOVERNANCE.md`.
**Last reviewed:** 2026-05-22 (Phase 17).

This document is the source of truth for plan structure. Prices are intentionally NOT listed as literal numbers — during pilot phase pricing is bespoke and the catalog is documented in `lib/plans.ts`. Section 8 names the Phase 18+ transition to public pricing.

---

## 1. Tier overview

Four plan tiers, in ascending order:

| Tier | Pricing today | Good fit for |
|---|---|---|
| Free | $0 | Solo evaluators, security-curious developers |
| Starter | Bespoke per-team | Teams of 5-20, one to three cloud accounts |
| Professional | Annual contract | Security teams of 20-100, active SOC across multiple accounts |
| Enterprise | Multi-year enterprise agreement | Regulated industries, large security organizations, future MSSP operators |

Each tier's full feature + quota matrix is defined declaratively in `frontend/lib/plans.ts:PLANS` — the single source of truth.

---

## 2. Quota dimensions

Five numeric quotas + one boolean (overage policy):

| Dimension | Notes |
|---|---|
| `scans_per_month` | Counted at the moment a scan completes (incl. simulated fallback). Reset monthly. |
| `exports_per_month` | Compliance PDF, findings CSV, audit CSV, executive PDF, SIEM NDJSON, SOC2 evidence pack — any export counts. |
| `webhook_subscriptions` | Count of active subscriptions (not deliveries). Hard cap. |
| `team_members` | Active user count on the tenant. Hard cap on creation. |
| `cloud_accounts` | Connected AWS / Azure / GCP accounts. Hard cap on connection. |
| `overage_allowed` | If true, going over the limit is supported (may trigger pricing review). If false, the action is blocked. |

Free tier has `overage_allowed: false` — all hard caps. Paid tiers have `overage_allowed: true` so a customer doesn't get blocked mid-incident response.

---

## 3. Usage-based components

Some dimensions are measured but **not currently used for pricing**. They are tracked so we can introduce usage-based billing in Phase 18+ if the customer cohort wants it:

- `webhooks_delivered` — successful deliveries (excludes retries).
- `webhooks_failed` — terminal failures (after exhausting retry budget).
- `notifications` — fan-out across email + in-app + webhook channels.
- `api_calls` — programmatic API calls outside the dashboard.
- `incidents_declared` — count of operator-declared incidents.
- `remediations_approved` — count of human-approved remediation actions.

Today the only enforcement is on `scans`, `exports`, `webhook_subscriptions`, `team_members`, and `cloud_accounts`. Everything else is measured for visibility.

---

## 4. Lifecycle stage thresholds

Customer lifecycle stage is **derived from usage signals**, not assigned manually. The derivation rule lives in `lib/lifecycle.ts:deriveLifecycle()` and is documented here so customers can verify it.

| Stage | Rule |
|---|---|
| `signed_up` | No recorded usage in the trailing-6-month window |
| `activating` | Has scanned but no exports / webhooks / incidents / remediations yet |
| `activated` | Using ≥1 workflow surface (export, webhook, incident, remediation) but not yet "engaged" by tenure |
| `engaged` | ≥3 months of recorded usage AND ≥3 distinct workflow surfaces |
| `dormant` | Was previously active; current month has zero usage |
| `churning` | Was previously active; last ≥2 consecutive months have zero usage |

The stage drives the commercial admin console's attention-needed sort (churning + dormant first). It does NOT drive any pricing change today.

---

## 5. Pricing philosophy (pilot phase)

While Tricognita is in early pilot phase, pricing is **bespoke per customer**. The reasons:

1. **Honest discovery.** We are still learning which workloads matter. A published list price would either lock in a bad number or be ignored anyway.
2. **No commitment without value.** Until a customer has 3+ months of measurable workflow engagement, an annualized contract is a guess. Bespoke gives both sides room to learn.
3. **Pilot terms favor the customer.** Most pilots convert to paid at a price below what the same customer would pay if signing today's published number.

What customers can expect:
- Free tier is genuinely free — no time bomb, no credit card.
- Starter pricing scales with team size + cloud account count.
- Professional pricing scales with deployment scope + SLA commitments.
- Enterprise pricing is fully negotiated.

---

## 6. What pricing is NOT today

- **Not per-scan or per-finding.** Customers should never feel that running another scan costs money on the margin.
- **Not per-user (above the included tier maximum).** We don't charge for an extra analyst — we may upgrade tier when the team outgrows the included cap.
- **Not for the security primitives.** Posture detection, attack-graph, audit logs, basic exports — all included in every paid tier.

Differentiation across tiers is in the **integration depth, automation, and governance surfaces** — not the core security visibility.

---

## 7. Plan change mechanics (today vs Phase 18+)

### Today

- Plan upgrade: customer emails sales; the founder updates `user.plan` via the admin tooling (`lib/users.ts:updatePlan`).
- Plan downgrade: same email flow; the downgrade respects current usage (no surprise feature removal mid-cycle).
- Quotas reset at the start of each calendar month.

### Phase 18+

- Self-serve upgrade via Stripe integration.
- Per-quota usage-cap enforcement with overage billing (where `overage_allowed: true`).
- Annual vs monthly pricing toggle for Starter and Professional.
- Pro-rated upgrades within a billing period.

The infrastructure for the Phase 18+ path is already in place (plans as data, usage counters per dimension, monthly auto-expiring keys). The missing piece is Stripe / billing wiring.

---

## 8. Plan change governance

- New tier additions: update `PLANS` in `lib/plans.ts` + `PLAN_RANK` in `lib/rbac.ts` + this document, in the same PR.
- Quota changes: update `lib/plans.ts`, then this section, then announce in release notes.
- Feature changes: update `PlanFeatures` in `lib/plans.ts` + the UI labels in `app/dashboard/plan/page.tsx` + this document.

No tier or quota changes are pushed to production without these three updates being in sync. The customer-visible plan page reads directly from `lib/plans.ts` so the dashboard always reflects the deployed catalog.

---

## 9. What the customer sees

`/dashboard/plan` is the customer-visible plan + usage page. It shows:

- Current plan with tagline + pricing summary + good-fit description.
- Lifecycle stage with reasoning + engagement signals.
- Quota usage bars with overage policy footnote.
- Feature comparison: their plan vs the next tier up.
- Mailto upgrade CTA with the target tier in the subject line.
- 6-month usage history.
- Footer pointer to this document.

What the customer **does NOT see**:
- Other customers' usage.
- Aggregate platform health (that's the admin commercial console).
- Pricing of other tiers as literal numbers (until Phase 18+).

---

## 10. Honest gaps to acknowledge

- **No self-serve billing.** Every paid customer is touched by the founder. Acceptable through ~50 customers; not scalable beyond.
- **No usage-based pricing yet.** The counters are in place; pricing model is not.
- **Per-quota enforcement is partial.** `scans` and `exports` are tracked; `team_members` and `cloud_accounts` are documented but not yet enforced at creation time (Phase 18+).
- **No BYOK on enterprise.** The plan catalog correctly shows `customer_managed_kms: false` on Enterprise — to be flipped when BYOK actually ships.
- **No annual discount math.** Bespoke negotiation handles this today; not coded.

These are not blockers for pilots; they are the Phase 18+ commercial roadmap.

---

Last reviewed: 2026-05-22 (Phase 17).
