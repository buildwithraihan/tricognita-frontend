export const dynamic = "force-dynamic";
import { GO_API } from "@/lib/jit-secret";

export async function GET(): Promise<Response> {
  try {
    const upstream = await fetch(`${GO_API}/healthz`, { cache: "no-store", signal: AbortSignal.timeout(3000) });
    if (!upstream.ok) throw new Error(String(upstream.status));
    return Response.json(await upstream.json(), { status: upstream.status });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn(`[healthz] upstream unreachable → ${msg}`);
    return Response.json(
      { status: "degraded", components: { api: "down", graph: "unknown", aria: "unknown" } },
      { status: 503 },
    );
  }
}
