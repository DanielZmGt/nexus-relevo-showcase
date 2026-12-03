import { verificarToken, type Env } from "./auth";
export { TenantRelay } from "./tenant-relay";

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const r = await verificarToken(req, env);
    if (!r.ok) return json({ error: r.motivo }, 401);

    const doId = env.TENANT_RELAY.idFromName(r.id.tenant);
    const stub = env.TENANT_RELAY.get(doId);
    const url = new URL(req.url);
    const params = new URLSearchParams(url.searchParams);
    params.delete("__caja");
    params.set("__caja", r.id.caja);
    const proxied = new Request(
      `https://do/${encodeURIComponent(url.pathname)}?${params.toString()}`,
      { method: req.method, body: req.body, headers: req.headers }
    );
    return stub.fetch(proxied);
  },
};

function json(x: unknown, status = 200): Response {
  return new Response(JSON.stringify(x), { status, headers: { "Content-Type": "application/json" } });
}
