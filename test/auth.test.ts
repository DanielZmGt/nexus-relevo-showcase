import { describe, it, expect } from "vitest";
import { verificarToken, type Env } from "../src/auth";
import { mintear, TEST_PUB_B64 } from "./helpers/token";

function env(pub: string | undefined = TEST_PUB_B64, deny = ""): Env {
  return { TENANT_RELAY: null as any, RELEVO_PUB_KEY: pub, RELEVO_DENYLIST: deny };
}
function req(tok?: string): Request {
  return new Request("https://relevo.test/eventos", {
    headers: tok ? { Authorization: `Bearer ${tok}` } : {},
  });
}

describe("verificarToken - firma y payload", () => {
  it("acepta un token bien firmado y devuelve la identidad", async () => {
    const r = await verificarToken(req(await mintear({ tenant: "lic-1", caja: "C3" })), env());
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.id).toEqual({ tenant: "lic-1", caja: "C3" });
  });

  it("rechaza sin header Authorization", async () => {
    const r = await verificarToken(req(), env());
    expect(r).toEqual({ ok: false, motivo: "no_autorizado" });
  });

  it("rechaza el stub viejo", async () => {
    const r = await verificarToken(req("test-token-tenantA-C1"), env());
    expect(r.ok).toBe(false);
  });

  it("rechaza una firma alterada", async () => {
    const tok = await mintear();
    const [B, S] = tok.split(".");
    const alterada = S.slice(0, 10) + (S[10] === "A" ? "B" : "A") + S.slice(11);
    expect(alterada).not.toBe(S);
    const r = await verificarToken(req(`${B}.${alterada}`), env());
    expect(r.ok).toBe(false);
  });

  it("rechaza un payload alterado tras firmar", async () => {
    const tok = await mintear({ tenant: "lic-1", caja: "C1" });
    const [, S] = tok.split(".");
    const otro = btoa(JSON.stringify({ v: 1, t: "lic-1", c: "C9", iat: 1, exp: 9e9, jti: "x" }))
      .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    const r = await verificarToken(req(`${otro}.${S}`), env());
    expect(r.ok).toBe(false);
  });

  it("rechaza version desconocida", async () => {
    const r = await verificarToken(req(await mintear({ v: 2 })), env());
    expect(r.ok).toBe(false);
  });

  it("rechaza tenant o caja fuera de charset", async () => {
    expect((await verificarToken(req(await mintear({ tenant: "mal tenant" })), env())).ok).toBe(false);
    expect((await verificarToken(req(await mintear({ caja: "C1/../C2" })), env())).ok).toBe(false);
  });

  it("rechaza token sin dos segmentos", async () => {
    expect((await verificarToken(req("solounsegmento"), env())).ok).toBe(false);
    expect((await verificarToken(req("a.b.c"), env())).ok).toBe(false);
  });

  it("rechaza una firma de largo distinto de 64 bytes", async () => {
    const [B] = (await mintear()).split(".");
    const corta = "AAAA";
    expect((await verificarToken(req(`${B}.${corta}`), env())).ok).toBe(false);
  });
});
