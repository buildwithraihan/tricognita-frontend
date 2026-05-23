# Tricognita — Customer Onboarding Guide

**Audience:** customer success, sales engineering, support.
**Companion to:** `docs/OPERATIONAL_RUNBOOK.md`, `docs/SECURITY_ARCHITECTURE.md`.
**Last reviewed:** Phase 9, 2026-05-22.

This document is the canonical guide for onboarding a new enterprise tenant. It assumes the customer has signed a contract and the platform tenant ADMIN has provisioned their org.

---

## 1. Pre-onboarding checklist (internal)

Before the customer logs in:

- [ ] Org record created in Go API (`POST /api/organizations`) with the agreed plan.
- [ ] First ADMIN user invited with a one-time password reset.
- [ ] Modules array set per the customer's contract:
  - Free: `["Overview", "Findings", "Compliance"]`
  - Starter: + `["FinOps", "DSPM", "Threat Intel"]`
  - Professional: + `["IaC", "K8s", "Zero Trust", "AI Security"]`
  - Enterprise: + `["API Keys", "Alert Routes", "Settings", "ARIA Console"]`
- [ ] Tenant id communicated to the customer for cross-account IAM trust policy.
- [ ] Welcome email sent with their login URL + first-step expectations.

---

## 2. Customer first-login flow

Once the customer signs in for the first time, the `/onboarding` wizard runs automatically. The wizard has 4 steps:

### Step 1 — Welcome

- Sets expectations: "3-step setup, takes 2 minutes".
- Trust strip explains tenant isolation, read-only default, operator approval.
- "Get started →" advances; "Skip setup, go to dashboard" exits (audit emitted).

### Step 2 — Connect AWS account

- Walks the customer through creating a cross-account IAM role.
- Required: IAM Role ARN. Optional: account label, account id, external id, regions.
- Trust principal:
  ```
  arn:aws:iam::265808836855:root
  ```
- Required managed policies: `ReadOnlyAccess` + `SecurityAudit`.
- Skip-for-now is supported (customer can add credentials later from the Accounts page).
- On submit: audit emission `credentials.connected` with `source=onboarding`.

### Step 3 — Alert notifications

- Customer specifies an alert email (defaults to their account email).
- Selects a primary compliance framework (CIS AWS, SOC 2, DPDP, NIST 800-53, ISO 27001, PCI-DSS).
- Multi-channel routing (PagerDuty, Slack, webhooks) is added later from `/dashboard/alert-routes` (Enterprise plan only).

### Step 4 — Done

- Confirmation that ARIA is ready + first scan will run shortly.
- Reaffirms "Observe Mode" (read-only by default).
- Up to 4 cards link the customer to their most-relevant first surfaces, filtered by role + modules.
- "Go to dashboard →" sets `trico_onboarded=1` in localStorage and emits the `user.invited` audit event with the chosen framework + regions + has_credential bit.

---

## 3. Post-onboarding — what to walk through

Within the first week of a tenant being onboarded, customer success should:

1. **Confirm first scan completed.** Audit row for `scan.completed` exists; findings page shows real data (not reference data).
2. **Walk the executive view.** `/dashboard/executive` — the 30-second CISO/board read. Confirms posture score, compliance overview, top attack paths.
3. **Set up alert routes (if Enterprise).** `/dashboard/alert-routes`. At minimum: P0 → on-call channel; P1 → SOC channel.
4. **Issue an API key (if needed).** `/dashboard/api-keys`. Walk them through the one-time reveal + the typed-confirmation revoke flow.
5. **Configure healing mode.** `/dashboard/settings` → ARIA Healing Mode. Default is MANUAL_APPROVAL; AUTONOMOUS is opt-in per environment.
6. **Compliance framework deep dive.** `/dashboard/compliance`. Identify their top 3 failing controls; agree on remediation timeline.
7. **Audit trail walkthrough.** `/dashboard/audit-trail`. The hash-linked tamper-evident chain is one of the most-requested SOC 2 evidence artifacts.

---

## 4. RBAC onboarding

For a new enterprise tenant, the customer's ADMIN typically creates these roles:

| Role | Use case | Capabilities |
|---|---|---|
| ADMIN | Platform owner (typically the IT/Security lead who signed the contract) | Everything |
| SECOPS | Security analyst — primary day-to-day operator | Findings, ARIA, scan trigger, remediation, alert routes |
| SOC_LEAD | SOC manager — triage + approval | Audit trail, healing mode change, incident-list |
| DEVSECOPS | Engineer running scans against IaC + K8s | IaC scan, K8s audit, ARIA, credentials |
| CLOUD_ENGINEER | Connects + manages cloud accounts | Credentials, DSPM, zero-trust |
| AUDITOR | Read-only compliance reviewer | Findings, compliance, audit-trail |
| FINOPS_ANALYST | Cost + zombie-resource analyst | FinOps module |
| CLIENT / VIEWER | Read-only stakeholder (executives, board) | Posture summary, compliance, executive view |

The full capability matrix is in `lib/rbac.ts:CAPABILITIES`. The customer's ADMIN can invite additional users from `/dashboard/users` (ADMIN-only).

---

## 5. Onboarding-blocker scenarios

| Scenario | Resolution |
|---|---|
| "I created the IAM role but the scan returns no findings" | Verify the trust policy includes our principal ARN. Verify `ReadOnlyAccess` AND `SecurityAudit` are attached. Test from AWS Console → IAM → Test the role's permissions. |
| "I want to use a specific external id for security" | Supported — set `extId` during the credential save. Recorded in the audit chain. |
| "We need SOC 2 Type II evidence" | Direct them to `/dashboard/audit-trail` for the hash-linked chain. The `soc2EvidencePack` entitlement (Enterprise tier) will eventually export the bundle automatically. |
| "We use SSO; can we skip password auth?" | `ssoIntegration` entitlement is Enterprise-tier; the integration is in `app/api/auth/login/route.ts` with provider hooks. Currently password+MFA only. |
| "Can I export findings to my SIEM?" | Use the API keys feature (Enterprise tier). `/dashboard/api-keys` issues a programmatic-access key; the customer's SIEM polls `/api/findings`. |
| "I don't see the FinOps module" | Confirm plan. FinOps is Starter-and-above. If they're Free, escalate to sales for an upgrade conversation. |

---

## 6. Communication touchpoints

| Touchpoint | Trigger | Who sends |
|---|---|---|
| Welcome email | Account created | Customer success |
| First-scan-complete email | `scan.completed` audit event with `metadata.first=true` | Automated (notify.ts) |
| Critical-finding alert | `notifyCriticalFinding()` fires | Automated |
| Healing mode change confirmation | `settings.healing_mode_changed` audit event | Automated + customer success confirms |
| Quarterly business review | Calendar | Customer success |

---

## 7. Health checks to run weekly per tenant

Until automated:

1. Pull `audit_logs` for the last 7 days; confirm the tenant has at least one `scan.completed` event.
2. Pull `audit_logs` for `auth.login` events; confirm at least one of their users logged in.
3. Check `tricognita:notifications:tenant:{tenantId}` LLEN; confirm it's not at the LTRIM cap of 200 (sign of unread alerts piling up).
4. From `/dashboard/admin/operations` (when cross-tenant matrix is available, Phase 10), confirm the tenant isn't sustained at quota cap.

Last reviewed: 2026-05-22 (Phase 9).
