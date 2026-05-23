"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import useSWR from "swr";
import {
  Bell,
  CheckCircle2,
  Cloud,
  Lock,
  Rocket,
  ShieldCheck,
} from "lucide-react";
import { useSession } from "@/lib/use-session";
import { emitAuditEvent } from "@/lib/audit-events";
import { fetcher } from "@/lib/swr-fetcher";

const AWS_REGIONS_DEFAULT = ["us-east-1", "ap-south-1"];
const AWS_REGIONS = [
  "us-east-1", "us-east-2", "us-west-1", "us-west-2",
  "ap-south-1", "ap-southeast-1", "ap-northeast-1",
  "eu-west-1", "eu-central-1", "ca-central-1",
];
const FRAMEWORKS = ["CIS AWS", "SOC 2", "DPDP", "NIST 800-53", "ISO 27001", "PCI-DSS"];

type Step = "welcome" | "connect" | "alerts" | "done";
const STEPS: Step[] = ["welcome", "connect", "alerts", "done"];
const STEP_LABELS: Record<Step, string> = {
  welcome: "Welcome",
  connect: "Connect AWS",
  alerts: "Alerting",
  done: "Done",
};

interface MeResponse {
  email?: string;
}

export default function OnboardingPage() {
  const router = useRouter();
  const { data: me } = useSWR<MeResponse>("/api/auth/me", fetcher, {
    revalidateOnFocus: false,
    shouldRetryOnError: false,
  });

  const [step, setStep] = useState<Step>("welcome");
  const [label, setLabel] = useState("");
  const [roleArn, setRoleArn] = useState("");
  const [accountId, setAccountId] = useState("");
  const [extId, setExtId] = useState("");
  const [regions, setRegions] = useState<string[]>(AWS_REGIONS_DEFAULT);
  const [alertEmail, setAlertEmail] = useState(me?.email ?? "");
  const [framework, setFramework] = useState("CIS AWS");
  const [saving, setSaving] = useState(false);
  const [credError, setCredError] = useState<string | null>(null);

  const stepIdx = STEPS.indexOf(step);

  function toggleRegion(r: string) {
    setRegions((prev) => (prev.includes(r) ? prev.filter((x) => x !== r) : [...prev, r]));
  }

  async function saveCredential() {
    if (!roleArn) {
      next();
      return;
    }
    setSaving(true);
    setCredError(null);
    try {
      const res = await fetch("/api/credentials", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: "aws",
          label: label || "My AWS Account",
          role_arn: roleArn,
          account_id: accountId,
          external_id: extId,
          regions,
        }),
      });
      if (!res.ok) throw new Error("Failed to save");
      // Audit emission — onboarding credential connect.
      void emitAuditEvent({
        type: "credentials.connected",
        resource: roleArn,
        metadata: { label, account_id: accountId, regions, source: "onboarding" },
      });
      next();
    } catch {
      setCredError("Could not save — you can add credentials later from Accounts.");
      next();
    } finally {
      setSaving(false);
    }
  }

  function next() {
    const idx = STEPS.indexOf(step);
    if (idx < STEPS.length - 1) setStep(STEPS[idx + 1]);
  }

  function finish() {
    if (typeof window !== "undefined")
      localStorage.setItem("trico_onboarded", "1");
    // Audit emission — onboarding completed.
    void emitAuditEvent({
      type: "user.invited",
      resource: "onboarding",
      metadata: { framework, regions, has_credential: Boolean(roleArn) },
    });
    router.push("/dashboard");
  }

  const percent = Math.round(((stepIdx + 1) / STEPS.length) * 100);

  return (
    <div
      className="min-h-screen flex flex-col items-center justify-center px-4"
      style={{ background: "var(--ink)", color: "var(--stone-50)" }}
    >
      {/* Stepper */}
      <div className="w-full max-w-xl mb-8">
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-[10px] font-mono uppercase tracking-widest text-[var(--stone-500)]">
            Setup · {STEP_LABELS[step]}
          </span>
          <span className="text-[10px] font-mono text-[var(--stone-500)]">
            Step {stepIdx + 1} of {STEPS.length}
          </span>
        </div>
        <div className="h-1 rounded-full overflow-hidden bg-[var(--ink-deep)]">
          <div
            className="h-full rounded-full transition-all duration-500"
            style={{
              width: `${percent}%`,
              background: "var(--matcha-500)",
            }}
          />
        </div>
      </div>

      <div className="w-full max-w-xl space-y-6">
        {step === "welcome" && (
          <div className="rounded-[var(--radius)] border border-[var(--sage-soft)] bg-[var(--moss-rise)] p-8 space-y-6 text-center">
            <div className="w-14 h-14 rounded-md mx-auto flex items-center justify-center bg-[var(--matcha-600)]/15 border border-[var(--sage-soft)]">
              <ShieldCheck size={26} className="text-[var(--matcha-200)]" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight">
                Welcome to Tricognita
              </h1>
              <p className="text-sm text-[var(--stone-400)] mt-2 leading-relaxed max-w-md mx-auto">
                ARIA-powered cloud security for AWS. This 3-step setup connects
                your account, configures alerting, and prepares your first scan.
                Takes about 2 minutes.
              </p>
            </div>
            <div className="grid grid-cols-3 gap-3 text-center">
              {[
                { icon: Cloud, label: "Connect AWS" },
                { icon: Bell, label: "Alert routing" },
                { icon: Rocket, label: "First scan" },
              ].map(({ icon: Icon, label: lab }) => (
                <div
                  key={lab}
                  className="rounded-md border border-[var(--sage-soft)] bg-[var(--moss)] p-3 flex flex-col items-center gap-1"
                >
                  <Icon size={18} className="text-[var(--matcha-300)]" />
                  <p className="text-[10px] text-[var(--stone-400)]">{lab}</p>
                </div>
              ))}
            </div>
            {/* Trust strip */}
            <div className="rounded-md border border-[var(--sage-soft)] bg-[var(--ink-deep)] p-3 grid grid-cols-3 gap-2 text-left">
              {[
                {
                  t: "Tenant-isolated",
                  s: "Your data is scoped to your tenant; cache flushed on auth boundaries.",
                },
                {
                  t: "Read-only by default",
                  s: "No writes until you opt in. ARIA proposes — you approve.",
                },
                {
                  t: "Operator approval",
                  s: "Destructive actions require OPERATOR tier + typed confirmation.",
                },
              ].map((r) => (
                <div key={r.t} className="flex items-start gap-2">
                  <Lock
                    size={10}
                    className="mt-1 text-[var(--matcha-400)] shrink-0"
                  />
                  <div>
                    <p className="text-[11px] font-semibold text-[var(--stone-200)]">
                      {r.t}
                    </p>
                    <p className="text-[10px] text-[var(--stone-500)] leading-snug">
                      {r.s}
                    </p>
                  </div>
                </div>
              ))}
            </div>
            <button
              onClick={next}
              className="w-full py-3 text-sm font-semibold text-white rounded-md transition-colors"
              style={{ background: "var(--matcha-600)" }}
            >
              Get started →
            </button>
            <button
              onClick={finish}
              className="text-xs text-[var(--stone-500)] hover:text-[var(--stone-300)] transition-colors"
            >
              Skip setup, go to dashboard
            </button>
          </div>
        )}

        {step === "connect" && (
          <div className="rounded-[var(--radius)] border border-[var(--sage-soft)] bg-[var(--moss-rise)] p-8 space-y-5">
            <div>
              <h2 className="text-lg font-bold tracking-tight text-[var(--stone-50)]">
                Connect your AWS account
              </h2>
              <p className="text-xs text-[var(--stone-500)] mt-1">
                Create a cross-account IAM role so ARIA can scan your resources
                read-only. You can skip this and add it later from the Accounts page.
              </p>
            </div>

            <div className="rounded-md border border-[var(--sage-soft)] bg-[var(--moss)] p-3 text-xs text-[var(--stone-400)] leading-relaxed">
              <span className="text-[var(--stone-200)] font-semibold">
                Quick setup:
              </span>{" "}
              In AWS Console → IAM → Create Role → Trusted entity:{" "}
              <code className="text-[var(--matcha-300)] font-mono">
                arn:aws:iam::265808836855:root
              </code>{" "}
              → Attach{" "}
              <code className="text-[var(--matcha-300)]">ReadOnlyAccess</code> +{" "}
              <code className="text-[var(--matcha-300)]">SecurityAudit</code>
            </div>

            <div className="space-y-3">
              <Field label="Account label">
                <input
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  placeholder="Production"
                  className={inputCls}
                />
              </Field>
              <Field label="IAM Role ARN *">
                <input
                  value={roleArn}
                  onChange={(e) => setRoleArn(e.target.value)}
                  placeholder="arn:aws:iam::123456789012:role/TricognitaReadOnly"
                  className={`${inputCls} font-mono`}
                />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="AWS Account ID">
                  <input
                    value={accountId}
                    onChange={(e) => setAccountId(e.target.value)}
                    placeholder="123456789012"
                    className={`${inputCls} font-mono`}
                  />
                </Field>
                <Field label="External ID">
                  <input
                    value={extId}
                    onChange={(e) => setExtId(e.target.value)}
                    placeholder="optional"
                    className={`${inputCls} font-mono`}
                  />
                </Field>
              </div>
              <Field label="Regions">
                <div className="flex flex-wrap gap-1.5">
                  {AWS_REGIONS.map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => toggleRegion(r)}
                      aria-pressed={regions.includes(r)}
                      className={`px-2 py-1 rounded text-[10px] font-mono transition-colors ${
                        regions.includes(r)
                          ? "bg-[var(--matcha-600)]/30 text-[var(--matcha-200)] ring-1 ring-[var(--matcha-500)]"
                          : "bg-[var(--moss)] text-[var(--stone-500)] hover:text-[var(--stone-300)] ring-1 ring-[var(--sage-soft)]"
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </Field>
            </div>

            {credError && (
              <p className="text-xs text-[var(--amber-clay)]">{credError}</p>
            )}

            <div className="flex gap-3">
              <button
                onClick={next}
                className="flex-1 py-2.5 text-sm text-[var(--stone-500)] hover:text-[var(--stone-300)] border border-[var(--sage-soft)] rounded-md transition-colors"
              >
                Skip for now
              </button>
              <button
                onClick={saveCredential}
                disabled={saving}
                className="flex-1 py-2.5 text-sm font-semibold text-white rounded-md transition-colors disabled:opacity-40"
                style={{ background: "var(--matcha-600)" }}
              >
                {saving ? "Connecting…" : "Connect & continue →"}
              </button>
            </div>
          </div>
        )}

        {step === "alerts" && (
          <div className="rounded-[var(--radius)] border border-[var(--sage-soft)] bg-[var(--moss-rise)] p-8 space-y-5">
            <div>
              <h2 className="text-lg font-bold tracking-tight text-[var(--stone-50)]">
                Set up alert notifications
              </h2>
              <p className="text-xs text-[var(--stone-500)] mt-1">
                ARIA emails this address on critical findings and autonomous
                remediations. You can configure multi-channel routing
                (PagerDuty, Slack, webhooks) later from Alert Routes.
              </p>
            </div>
            <div className="space-y-4">
              <Field label="Alert email">
                <input
                  type="email"
                  value={alertEmail || me?.email || ""}
                  onChange={(e) => setAlertEmail(e.target.value)}
                  placeholder="security@yourcompany.com"
                  className={inputCls}
                />
              </Field>
              <Field label="Primary compliance framework">
                <div className="grid grid-cols-3 gap-2">
                  {FRAMEWORKS.map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setFramework(f)}
                      aria-pressed={framework === f}
                      className={`py-2 px-3 rounded-md text-xs font-semibold transition-colors ${
                        framework === f
                          ? "bg-[var(--matcha-600)]/30 text-[var(--matcha-200)] ring-1 ring-[var(--matcha-500)]"
                          : "bg-[var(--moss)] text-[var(--stone-500)] hover:text-[var(--stone-300)] ring-1 ring-[var(--sage-soft)]"
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </Field>
            </div>
            <div className="flex gap-3">
              <button
                onClick={next}
                className="flex-1 py-2.5 text-sm text-[var(--stone-500)] hover:text-[var(--stone-300)] border border-[var(--sage-soft)] rounded-md transition-colors"
              >
                Skip
              </button>
              <button
                onClick={next}
                className="flex-1 py-2.5 text-sm font-semibold text-white rounded-md transition-colors"
                style={{ background: "var(--matcha-600)" }}
              >
                Save & continue →
              </button>
            </div>
          </div>
        )}

        {step === "done" && (
          <DoneStep finish={finish} framework={framework} />
        )}
      </div>
    </div>
  );
}

const inputCls =
  "w-full bg-[var(--ink-deep)] border border-[var(--sage-soft)] rounded-md px-3 py-2 text-sm text-[var(--stone-100)] placeholder:text-[var(--stone-600)] focus:outline-none focus:border-[var(--matcha-400)] focus:ring-1 focus:ring-[var(--matcha-400)]/30 transition";

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label className="block text-[10px] uppercase tracking-widest text-[var(--stone-500)] mb-1">
        {label}
      </label>
      {children}
    </div>
  );
}

function DoneStep({
  finish,
  framework,
}: {
  finish: () => void;
  framework: string;
}) {
  const { role, modules } = useSession();

  const ALL_CARDS: Array<{
    label: string;
    desc: string;
    href: string;
    module?: string;
    roles?: string[];
  }> = [
    { label: "Findings",     desc: "ARIA-detected misconfigurations",          href: "/dashboard/findings",     module: "Findings"     },
    { label: "Compliance",   desc: `${framework} posture score`,               href: "/dashboard/compliance",   module: "Compliance"   },
    { label: "Threat Intel", desc: "IOC lookup & MITRE ATT&CK",                href: "/dashboard/threat-intel", module: "Threat Intel" },
    { label: "K8s Audit",    desc: "CIS K8s benchmark scan",                   href: "/dashboard/k8s",          roles: ["ADMIN", "SECOPS", "SOC_LEAD", "DEVSECOPS"] },
    { label: "ARIA Console", desc: "Real-time policy + remediation engine",    href: "/dashboard/aria",         roles: ["ADMIN", "SECOPS", "SOC_LEAD", "DEVSECOPS"] },
    { label: "Settings",     desc: "Approval mode, alerts, integrations",      href: "/dashboard/settings",     roles: ["ADMIN", "SECOPS"] },
  ];

  function visible(card: (typeof ALL_CARDS)[number]): boolean {
    if (modules && modules.length > 0 && card.module)
      return modules.includes(card.module);
    if (card.roles && (!role || !card.roles.includes(role))) return false;
    return true;
  }

  const cards = ALL_CARDS.filter(visible).slice(0, 4);

  return (
    <div className="rounded-[var(--radius)] border border-[var(--sage-soft)] bg-[var(--moss-rise)] p-8 space-y-6 text-center">
      <div className="w-14 h-14 rounded-full mx-auto flex items-center justify-center bg-[var(--matcha-600)]/15 border border-[var(--matcha-500)]/40">
        <CheckCircle2 size={26} className="text-[var(--matcha-300)]" />
      </div>
      <div>
        <h2 className="text-xl font-bold tracking-tight text-[var(--stone-50)]">
          You&apos;re all set.
        </h2>
        <p className="text-sm text-[var(--stone-400)] mt-2 leading-relaxed max-w-md mx-auto">
          ARIA is ready. Your first scan will run in the next few minutes.
          You&apos;re in{" "}
          <span className="text-[var(--matcha-300)]">Observe Mode</span> —
          read-only, tenant-isolated, no writes until you opt in.
        </p>
      </div>
      <div className="grid grid-cols-2 gap-3 text-left">
        {cards.map((item) => (
          <a
            key={item.href}
            href={item.href}
            className="rounded-md border border-[var(--sage-soft)] bg-[var(--moss)] p-3 hover:border-[var(--matcha-500)]/50 transition-colors group"
          >
            <p className="text-xs font-semibold text-[var(--stone-200)] group-hover:text-[var(--matcha-200)] transition-colors">
              {item.label}
            </p>
            <p className="text-[10px] text-[var(--stone-600)] mt-0.5">
              {item.desc}
            </p>
          </a>
        ))}
      </div>
      <button
        onClick={finish}
        className="w-full py-3 text-sm font-semibold text-white rounded-md transition-colors"
        style={{ background: "var(--matcha-600)" }}
      >
        Go to dashboard →
      </button>
    </div>
  );
}
