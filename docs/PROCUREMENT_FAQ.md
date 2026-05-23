# Tricognita — Procurement & Compliance FAQ

**Audience:** Enterprise procurement, vendor risk management, compliance reviewers.
**Purpose:** The questions enterprise procurement asks before signing — answered directly.
**Companion to:** `SECURITY_REVIEW.md`, `BOUNDARY_VERIFICATION.md`, `SCALE_CEILINGS.md`, `RECOVERY_PLAYBOOK.md`.
**Last reviewed:** 2026-05-22 (Phase 14).

Procurement reviews follow a pattern. This FAQ answers the recurring questions so the answers are consistent across every review.

---

## Company & product

**Q: What does Tricognita do?**
Multi-tenant cloud security posture management (CSPM) with AI-assisted remediation. AWS / Azure / GCP asset inventory, security findings, compliance scoring, attack-path analysis, and an autonomous-but-supervised remediation engine (ARIA) for known-good fixes.

**Q: Where do you run?**
- Frontend / BFF: Vercel (multi-region edge, primary `iad1`).
- Go API: Fly.io, region configurable per deployment (default Asia-Pacific).
- Database: Neon Postgres, regional (configurable per deployment).
- Object storage: AWS S3, customer-configurable bucket per tenant.
- Cache / queue: Upstash Redis (REST), regional.

**Q: How long has the platform been operational?**
The platform reached its current operational architecture in 2026 across 13 development phases; Phase 14 is the enterprise-readiness phase. Earlier phases were prototype.

**Q: Funding status / company stability?**
This is bilateral disclosure; the founder will share funding and runway status under NDA during the review.

---

## Deployment model

**Q: Is this SaaS or self-hosted?**
SaaS today. Single-tenant SaaS (dedicated infrastructure per customer) is available on enterprise tier. Self-hosted is on the roadmap (`Phase 16+`) but not delivered.

**Q: Single-tenant or multi-tenant?**
Multi-tenant by default with hard tenant isolation (see `SECURITY_REVIEW.md §3`). Single-tenant deployments are available for enterprise customers with regulatory requirements.

**Q: Data residency?**
Today: data resides in the region of the deployment (Singapore by default, US available on request).
Configurable: yes, with reasonable notice for an alternate region.
Multi-region active-active: not yet.

**Q: How do customer cloud credentials reach you?**
Customers grant cross-account IAM access to a Tricognita-controlled role; Tricognita assumes the role using AWS STS. **The platform never receives or stores long-lived customer cloud credentials.**

For Azure / GCP, the equivalent OIDC federation pattern is used.

---

## Security review

**Q: Do you have SOC 2?**
Type II is in progress with an external auditor; expected completion timeline shared under NDA. Type I evidence available on request.

**Q: ISO 27001?**
Not yet certified. Many of the underlying controls (vendor management, change management, incident response, access control) are documented in `SECURITY_REVIEW.md`, `OPERATIONAL_RUNBOOK.md`, and `RECOVERY_PLAYBOOK.md`. Certification is a Phase-16+ roadmap item.

**Q: HIPAA / PCI / FedRAMP?**
Not in scope today. The platform does not process PHI or cardholder data. FedRAMP is a multi-year compliance program and not currently planned.

**Q: Who has access to customer data inside Tricognita?**
- Engineering: production database access is restricted to founder-engineer; bastion + audit-logged.
- Support: read-only via an internal admin tier; impersonation is audit-logged and time-limited.
- Vendors (Vercel, Fly, Neon, Upstash, AWS): each has its own SOC 2 program. We do not allow vendor-side access to plaintext customer data — secrets are encrypted at rest with platform-managed KMS keys.

**Q: Encryption at rest?**
- Postgres (Neon): AES-256, Neon-managed.
- Redis (Upstash): AES-256, Upstash-managed.
- S3 archives: SSE-S3 by default; customer-managed KMS available on request.
- Customer cloud credentials: KMS envelope encryption at the application layer (so Postgres-side decrypt requires KMS authorization).

**Q: Encryption in transit?**
TLS 1.2+ everywhere. HSTS preload-eligible (`max-age=63072000; includeSubDomains; preload`).

**Q: BYOK / Customer-Managed KMS (CMK)?**
Not today. On the Phase-16+ roadmap. Today the platform manages all KMS keys.

**Q: Penetration testing?**
Internal continuous testing today. Third-party annual pen test is scheduled to align with the SOC 2 Type II audit window.

---

## Architecture review

**Q: Can we get an architecture review with your engineering team?**
Yes. A 60-minute call covers: high-level architecture diagram, auth boundary walkthrough, tenant isolation evidence (live grep against the repo), and the recovery playbook. We can also do this asynchronously by walking through the doc set.

**Q: Can we audit the code?**
Source code review for enterprise prospects is available on request, NDA-gated. The architecture docs (`SECURITY_REVIEW.md`, `BOUNDARY_VERIFICATION.md`) are designed to answer most review questions without requiring code access.

**Q: Are there third-party libraries we should know about?**
- Frontend: Next.js 16, React 19, Tailwind 4, SWR, xyflow (attack graph), framer-motion.
- Go API: standard library + AWS SDK + Bedrock + SageMaker. Minimal third-party dependencies.
- Both: lockfiles checked in (`package-lock.json`, `go.sum`); Renovate proposes upgrades with human review.

**Q: How do you handle vulnerable dependencies?**
- npm: GitHub Dependabot alerts; high/critical CVEs are triaged within 7 days.
- Go: `govulncheck` runs in CI.
- No deploy ships with a known critical CVE in a runtime dependency.

---

## Support & escalation

**Q: What support tier is included?**
Today: founder-engineer support. Email response within one business day (Singapore hours).
Enterprise tier: pre-negotiated SLA with response-time commitments. Currently best-effort overnight + business-hours primary.

**Q: 24/7 support?**
Not yet. Follow-the-sun coverage depends on Series A staffing.

**Q: Incident communication?**
We commit to:
- Acknowledge a customer-reported incident within 1 business hour (Singapore hours).
- Status updates every 4 hours until resolution.
- Post-incident report within 48h of resolution.

**Q: Escalation path?**
1. `support@tricognita.com` — standard support, ticket-tracked.
2. `incidents@tricognita.com` — actively-impacting issues, paged.
3. Founder direct contact — enterprise customers, contractual.

---

## Operational guarantees

**Q: What's your uptime commitment?**
99.9% target on Pro tier. Enterprise contracts negotiate specific SLAs. Today's actual uptime is monitored and shared on request (no public status page yet; on the Phase-15 roadmap).

**Q: What's your RTO / RPO?**
- RTO (recovery time): documented per-component in `RECOVERY_PLAYBOOK.md`. Vercel rollback < 1 minute; Fly rollback < 2 minutes; Neon PITR (point-in-time recovery) within the Neon plan's retention.
- RPO (data loss): Neon continuous replication on Pro tier (~seconds). Best-effort during a regional Neon outage.

**Q: Backup strategy?**
- Postgres: Neon-native continuous backup + retention per plan.
- Redis: ephemeral by design; loss-tolerant data only.
- S3 archives: versioned bucket; 7-year retention by default; customer can mandate longer.
- Audit logs: never deleted from production database; archived to S3.

**Q: What happens to our data when we stop being a customer?**
- Cancellation triggers a 30-day grace period.
- On end-of-grace, customer-data rows are deleted from all tables, Redis keys purged by tenant pattern.
- Audit logs are retained for the regulatory window stated in the agreement (typically 7 years).
- A deletion certificate is provided on request.

---

## Roadmap transparency

**Q: What's the next major release?**
Phase 15: load-test harness, optimistic-concurrency tokens on incidents, status page.
Phase 16+: BYOK, self-hosted option exploration, second-region active-active.

**Q: How do you decide what to build?**
- Customer impact (revealed via support tickets + design-partner conversations).
- Security / compliance gaps surfaced during reviews.
- Platform debt that the team can name and quantify.

**Q: Can we influence the roadmap?**
Enterprise customers have a quarterly roadmap review with the founder-engineer. Specific feature requests can be tied to contract milestones.

---

## What we are honest about

These are the gaps. They are the same in writing here, on a call, and in the security review pack. Inconsistency between any of these would be a red flag and rightly so.

| Gap | Status | Target |
|---|---|---|
| SOC 2 Type II | In progress | Aligned with audit window |
| 24/7 on-call | Best-effort overnight today | Series A funded |
| Multi-region active-active | Single-region today | Phase 16+ |
| Customer-managed KMS (BYOK) | Platform KMS only | Phase 16+ |
| Self-hosted option | SaaS only | Roadmap exploration |
| Public status page | None today | Phase 15 |
| Third-party annual pen test | Internal continuous | Aligned with SOC 2 |
| BFF load-test harness | Backend load-tested; BFF estimated | Phase 15 |

A customer who reads this FAQ + `SECURITY_REVIEW.md` should know exactly what they are buying and what's not yet there. The platform is honest by design — overselling the gaps would break the trust this document depends on.

---

## How to engage

| Stage | Contact | Time commitment |
|---|---|---|
| Initial security questionnaire | Email `security@tricognita.com` with the SIG / VSA / CAIQ; we'll return it within 5 business days. | Async |
| Architecture review | Schedule via the founder. | 60 minutes |
| Pen-test results review | Under NDA. | 30 minutes |
| Contract negotiation | Founder-direct for enterprise. | Varies |

---

Last reviewed: 2026-05-22 (Phase 14).
