"use client";

import { useState } from "react";
import useSWR from "swr";
import { CheckCircle2, Cloud, Plug, Plus, Trash2, XCircle } from "lucide-react";
import { useSession } from "@/lib/use-session";
import { canDo, swrKey } from "@/lib/rbac";
import { emitAuditEvent } from "@/lib/audit-events";
import { PageRestrictedGuard } from "../components/PageRestrictedGuard";
import {
  Badge,
  BadgeIntent,
  Button,
  Card,
  CardHeader,
  ConfirmDangerous,
  EmptyState,
  HStack,
  PageShell,
  StatusDot,
  Table,
  TBody,
  TBodyEmpty,
  TD,
  TH,
  THead,
  TR,
} from "@/lib/ui";

const AWS_REGIONS = [
  "us-east-1", "us-east-2", "us-west-1", "us-west-2",
  "ap-south-1", "ap-southeast-1", "ap-southeast-2", "ap-northeast-1",
  "eu-west-1", "eu-west-2", "eu-central-1", "ca-central-1",
];

interface Credential {
  id: string;
  provider: string;
  label: string;
  account_id: string;
  role_arn: string;
  regions: string[];
  status: "active" | "error" | "untested";
  last_scan_at: string | null;
  created_at: string;
}

const STATUS_INTENT: Record<Credential["status"], BadgeIntent> = {
  active: "success",
  error: "danger",
  untested: "neutral",
};

const fetcher = (url: string) => fetch(url).then((r) => r.json());

const EMPTY_FORM = {
  provider: "aws",
  label: "",
  account_id: "",
  role_arn: "",
  external_id: "",
  regions: ["us-east-1", "ap-south-1"],
};

const INPUT_CLASS =
  "w-full bg-[var(--ink-deep)] border border-[var(--sage-soft)] rounded px-3 py-2 text-sm text-[var(--stone-100)] placeholder:text-[var(--stone-600)] focus:outline-none focus:border-[var(--matcha-400)] focus:ring-1 focus:ring-[var(--matcha-400)]/30 transition";
const INPUT_MONO = INPUT_CLASS + " font-mono";
const LABEL_CLASS =
  "block text-[10px] font-mono uppercase tracking-widest text-[var(--stone-500)] mb-1";

const TRUST_POLICY = `{
  "Version": "2012-10-17",
  "Statement": [{
    "Effect": "Allow",
    "Principal": { "AWS": "arn:aws:iam::265808836855:root" },
    "Action": "sts:AssumeRole",
    "Condition": {
      "StringEquals": { "sts:ExternalId": "YOUR_EXTERNAL_ID" }
    }
  }]
}`;

export default function CredentialsPage() {
  const { role } = useSession();
  const hasAccess = canDo(role, "viewCredentials");

  const { data, mutate, isLoading } = useSWR<{ credentials: Credential[] }>(
    swrKey(hasAccess, "/api/credentials"),
    fetcher,
  );
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ ...EMPTY_FORM });
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [removeTarget, setRemoveTarget] = useState<Credential | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  // Per-row connection-test state. Keyed by credential id.
  const [testing, setTesting] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<
    Record<string, { ok: boolean; message: string; account_id?: string }>
  >({});

  const creds = data?.credentials ?? [];
  const activeCount = creds.filter((c) => c.status === "active").length;

  function toggleRegion(r: string) {
    setForm((f) => ({
      ...f,
      regions: f.regions.includes(r)
        ? f.regions.filter((x) => x !== r)
        : [...f.regions, r],
    }));
  }

  async function save() {
    if (!form.label || !form.role_arn) {
      setError("Label and Role ARN are required.");
      return;
    }
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch("/api/credentials", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      if (!res.ok) {
        const e = await res.json();
        throw new Error(e.error ?? "Save failed");
      }
      setSuccess("Account connected successfully.");
      setShowForm(false);
      const savedForm = { ...form };
      setForm({ ...EMPTY_FORM });
      await mutate();
      void emitAuditEvent({
        type: "credentials.connected",
        resource: savedForm.role_arn,
        metadata: {
          label: savedForm.label,
          provider: savedForm.provider,
          account_id: savedForm.account_id,
          regions: savedForm.regions,
        },
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to save.");
    } finally {
      setSaving(false);
    }
  }

  async function testConnection(c: Credential) {
    setTesting(c.id);
    try {
      const res = await fetch("/api/credentials/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: c.provider,
          role_arn: c.role_arn,
          regions: c.regions,
        }),
      });
      const body = await res.json().catch(() => ({}));
      const result = {
        ok: Boolean(body.ok),
        message: body.message ?? (res.ok ? "Connection valid." : "Validation failed."),
        account_id: body.account_id,
      };
      setTestResults((prev) => ({ ...prev, [c.id]: result }));
    } catch (e) {
      setTestResults((prev) => ({
        ...prev,
        [c.id]: {
          ok: false,
          message:
            e instanceof Error
              ? e.message
              : "Network error reaching the validator.",
        },
      }));
    } finally {
      setTesting(null);
    }
  }

  async function confirmRemove() {
    if (!removeTarget) return;
    const target = removeTarget;
    setDeleting(target.id);
    try {
      await fetch("/api/credentials", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: target.id }),
      });
      await mutate();
      void emitAuditEvent({
        type: "credentials.removed",
        resource: target.role_arn,
        metadata: { label: target.label, account_id: target.account_id },
      });
    } finally {
      setDeleting(null);
      setRemoveTarget(null);
    }
  }

  if (!hasAccess) {
    return (
      <PageRestrictedGuard
        capability="viewCredentials"
        title="Cloud Account Credentials"
        description="Manage AWS cross-account IAM roles for resource scanning."
        allowedRoles={["ADMIN", "SECOPS", "CLOUD_ENGINEER", "DEVSECOPS"]}
        subtitle="Cloud Accounts"
      >
        {null}
      </PageRestrictedGuard>
    );
  }

  const meta = (
    <HStack gap="sm" align="center" wrap>
      <StatusDot
        intent={isLoading ? "info" : activeCount > 0 ? "success" : "warning"}
        pulse={isLoading}
        size="sm"
        label={
          isLoading
            ? "Loading accounts…"
            : `${activeCount} of ${creds.length} active`
        }
      />
      <Badge intent="violet" variant="subtle" size="xs">SECOPS scope</Badge>
    </HStack>
  );

  return (
    <PageShell
      eyebrow="Administration · Cloud accounts"
      title="Cloud Accounts"
      description="Connect AWS accounts via cross-account IAM roles. ARIA uses read-only access to scan resources, findings, and compliance posture."
      meta={meta}
      actions={
        !showForm && (
          <Button
            variant="primary"
            size="md"
            icon={<Plus size={12} />}
            onClick={() => {
              setShowForm(true);
              setError(null);
              setSuccess(null);
            }}
          >
            Connect account
          </Button>
        )
      }
      width="default"
      density="tight"
    >
      {success && (
        <Card variant="success" density="comfortable">
          <p className="text-sm text-[var(--matcha-200)]">{success}</p>
        </Card>
      )}

      {showForm && (
        <Card variant="elevated" density="spacious">
          <CardHeader
            eyebrow="Connect AWS account"
            title="Cross-account IAM role"
            description="ARIA assumes this role with read-only access to inventory resources and evaluate posture."
          />

          <Card variant="ghost" density="comfortable" className="bg-[var(--moss)] border-[var(--sage-soft)]">
            <p className="text-[11px] font-semibold text-[var(--stone-200)] mb-2">Setup guide</p>
            <ol className="text-xs text-[var(--stone-400)] leading-relaxed space-y-1 list-decimal list-inside">
              <li>
                Create an IAM role with{" "}
                <code className="text-[var(--matcha-300)]">ReadOnlyAccess</code> +{" "}
                <code className="text-[var(--matcha-300)]">SecurityAudit</code> policies.
              </li>
              <li>
                Set the trust relationship to allow{" "}
                <code className="text-[var(--matcha-300)] font-mono">arn:aws:iam::265808836855:root</code>{" "}
                to assume the role.
              </li>
              <li>
                Add an external ID condition (recommended) and paste the values below.
              </li>
            </ol>
          </Card>

          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={LABEL_CLASS}>Label *</label>
              <input
                value={form.label}
                onChange={(e) => setForm((f) => ({ ...f, label: e.target.value }))}
                placeholder="e.g. Production — us-east-1"
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label className={LABEL_CLASS}>AWS Account ID</label>
              <input
                value={form.account_id}
                onChange={(e) => setForm((f) => ({ ...f, account_id: e.target.value }))}
                placeholder="123456789012"
                className={INPUT_MONO}
              />
            </div>
            <div className="sm:col-span-2">
              <label className={LABEL_CLASS}>IAM Role ARN *</label>
              <input
                value={form.role_arn}
                onChange={(e) => setForm((f) => ({ ...f, role_arn: e.target.value }))}
                placeholder="arn:aws:iam::123456789012:role/TricognitaReadOnly"
                className={INPUT_MONO}
              />
            </div>
            <div>
              <label className={LABEL_CLASS}>External ID (optional)</label>
              <input
                value={form.external_id}
                onChange={(e) => setForm((f) => ({ ...f, external_id: e.target.value }))}
                placeholder="tricognita-external-id"
                className={INPUT_MONO}
              />
            </div>
          </div>

          <div className="mt-4">
            <label className={LABEL_CLASS}>Regions to scan</label>
            <HStack gap="xs" wrap>
              {AWS_REGIONS.map((r) => {
                const selected = form.regions.includes(r);
                return (
                  <button
                    key={r}
                    type="button"
                    onClick={() => toggleRegion(r)}
                    aria-pressed={selected}
                    className={`px-2.5 py-1 rounded text-[10px] font-mono transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--matcha-400)]/50 ${
                      selected
                        ? "bg-[var(--matcha-600)]/30 text-[var(--matcha-200)] ring-1 ring-[var(--matcha-500)]"
                        : "bg-[var(--moss)] text-[var(--stone-500)] hover:text-[var(--stone-300)] ring-1 ring-[var(--sage-soft)]"
                    }`}
                  >
                    {r}
                  </button>
                );
              })}
            </HStack>
          </div>

          {error && (
            <p className="text-xs text-[var(--ember-glow)] font-mono mt-3">{error}</p>
          )}

          <HStack gap="sm" justify="end" className="mt-5">
            <Button variant="ghost" size="md" onClick={() => setShowForm(false)}>
              Cancel
            </Button>
            <Button variant="primary" size="md" loading={saving} onClick={save}>
              Connect account
            </Button>
          </HStack>
        </Card>
      )}

      <Table density="comfortable">
        <THead>
          <TR>
            <TH>Account</TH>
            <TH>Role ARN</TH>
            <TH>Regions</TH>
            <TH>Status</TH>
            <TH>Last scan</TH>
            <TH align="right">Actions</TH>
          </TR>
        </THead>
        <TBody>
          {creds.length === 0 ? (
            <TBodyEmpty colSpan={6}>
              <EmptyState
                icon={<Cloud size={24} className="text-[var(--matcha-300)]" />}
                title="No cloud accounts connected"
                description="Connect your first AWS account to start scanning resources and detecting misconfigurations."
                action={
                  <Button
                    variant="primary"
                    size="md"
                    icon={<Plus size={12} />}
                    onClick={() => setShowForm(true)}
                  >
                    Connect AWS account
                  </Button>
                }
              />
            </TBodyEmpty>
          ) : (
            creds.map((c) => (
              <TR key={c.id}>
                <TD>
                  <p className="font-semibold text-[var(--stone-100)]">{c.label}</p>
                  <p className="text-[11px] text-[var(--stone-500)] font-mono mt-0.5">
                    {c.account_id || "—"}
                  </p>
                </TD>
                <TD mono truncate className="max-w-[260px]" title={c.role_arn}>
                  {c.role_arn.length > 40 ? `…${c.role_arn.slice(-37)}` : c.role_arn}
                </TD>
                <TD>
                  <HStack gap="xs" wrap>
                    {(c.regions ?? []).slice(0, 3).map((r) => (
                      <Badge key={r} intent="neutral" variant="subtle" size="xs" mono>
                        {r}
                      </Badge>
                    ))}
                    {(c.regions ?? []).length > 3 && (
                      <span className="text-[10px] text-[var(--stone-600)]">
                        +{c.regions.length - 3}
                      </span>
                    )}
                  </HStack>
                </TD>
                <TD>
                  <Badge intent={STATUS_INTENT[c.status]} variant="subtle" size="sm">
                    {c.status}
                  </Badge>
                </TD>
                <TD>
                  {c.last_scan_at ? new Date(c.last_scan_at).toLocaleString() : "Never"}
                </TD>
                <TD align="right">
                  <HStack gap="xs" justify="end" align="center">
                    {testResults[c.id] && (
                      <Badge
                        intent={testResults[c.id].ok ? "success" : "danger"}
                        variant="subtle"
                        size="xs"
                        title={testResults[c.id].message}
                      >
                        {testResults[c.id].ok ? (
                          <>
                            <CheckCircle2 size={9} className="mr-1" />
                            {testResults[c.id].account_id ? (
                              <span className="font-mono">
                                {testResults[c.id].account_id}
                              </span>
                            ) : (
                              "Valid"
                            )}
                          </>
                        ) : (
                          <>
                            <XCircle size={9} className="mr-1" />
                            Failed
                          </>
                        )}
                      </Badge>
                    )}
                    <Button
                      variant="ghost"
                      size="xs"
                      icon={<Plug size={10} />}
                      loading={testing === c.id}
                      onClick={() => testConnection(c)}
                    >
                      Test
                    </Button>
                    <Button
                      variant="ghost"
                      size="xs"
                      icon={<Trash2 size={10} />}
                      loading={deleting === c.id}
                      onClick={() => setRemoveTarget(c)}
                      className="text-[var(--ember-glow)] hover:text-[var(--ember)]"
                    >
                      Remove
                    </Button>
                  </HStack>
                </TD>
              </TR>
            ))
          )}
        </TBody>
      </Table>

      <Card variant="default" density="spacious">
        <CardHeader
          eyebrow="Reference"
          title="IAM trust policy template"
          description="Attach this to the IAM role's trust relationship, alongside the ReadOnlyAccess + SecurityAudit managed policies."
        />
        <pre className="text-[11px] font-mono text-[var(--stone-200)] bg-[var(--ink-deep)] border border-[var(--sage-soft)] rounded-[var(--radius)] p-4 overflow-x-auto whitespace-pre-wrap">
{TRUST_POLICY}
        </pre>
      </Card>

      <ConfirmDangerous
        open={removeTarget !== null}
        onClose={() => setRemoveTarget(null)}
        onConfirm={confirmRemove}
        loading={deleting !== null}
        title="Remove cloud account?"
        description={
          <>
            This will disconnect{" "}
            <span className="font-mono text-[var(--stone-100)]">
              {removeTarget?.label}
            </span>{" "}
            from Tricognita. ARIA will stop scanning this account immediately;
            historical findings remain in the audit trail. The IAM role in
            your AWS account is NOT modified — only the connection is removed.
            Reconnect later by re-entering the role ARN.
          </>
        }
        detail={removeTarget ? removeTarget.role_arn : undefined}
        confirmPhrase="REMOVE"
        confirmLabel="Disconnect account"
      />
    </PageShell>
  );
}
