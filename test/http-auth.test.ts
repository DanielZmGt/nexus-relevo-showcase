import { SELF } from "cloudflare:test";
import { describe, it, expect } from "vitest";
import { mintear } from "./helpers/token";

async function get(tok: string) {
  return SELF.fetch("https://relevo.test/eventos?desde=0", {
    headers: { Authorization: `Bearer ${tok}` },
  });
}
const ahora = () => Math.floor(Date.now() / 1000);

describe("401 distinguibles", () => {
  it("token valido pasa", async () => {
    const r = await get(await mintear({ tenant: "tenantHA", caja: "C1" }));
    expect(r.status).toBe(200);
    await r.json();
  });

  it("sin Authorization -> no_autorizado", async () => {
    const r = await SELF.fetch("https://relevo.test/eventos?desde=0");
    expect(r.status).toBe(401);
    expect(await r.json()).toEqual({ error: "no_autorizado" });
  });

  it("basura -> no_autorizado", async () => {
    const r = await get("basura");
    expect(r.status).toBe(401);
    expect(await r.json()).toEqual({ error: "no_autorizado" });
  });

  it("expirado -> token_expirado", async () => {
    const r = await get(await mintear({ iat: ahora() - 7200, exp: ahora() - 60 }));
    expect(r.status).toBe(401);
    expect(await r.json()).toEqual({ error: "token_expirado" });
  });
});
