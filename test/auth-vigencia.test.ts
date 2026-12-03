import { describe, it, expect } from "vitest";
import { verificarToken, type Env } from "../src/auth";
import { mintear, TEST_PUB_B64 } from "./helpers/token";

function env(deny = ""): Env {
  return { TENANT_RELAY: null as any, RELEVO_PUB_KEY: TEST_PUB_B64, RELEVO_DENYLIST: deny };
}
function req(tok: string): Request {
  return new Request("https://relevo.test/eventos", { headers: { Authorization: `Bearer ${tok}` } });
}
const ahora = () => Math.floor(Date.now() / 1000);

describe("vigencia y revocacion", () => {
  it("rechaza un token expirado con motivo propio", async () => {
    const tok = await mintear({ iat: ahora() - 7200, exp: ahora() - 3600 });
    expect(await verificarToken(req(tok), env())).toEqual({ ok: false, motivo: "token_expirado" });
  });

  it("acepta un token vigente", async () => {
    const tok = await mintear({ iat: ahora() - 10, exp: ahora() + 600 });
    expect((await verificarToken(req(tok), env())).ok).toBe(true);
  });

  it("rechaza un iat mas de 60s en el futuro", async () => {
    const tok = await mintear({ iat: ahora() + 600, exp: ahora() + 7200 });
    expect((await verificarToken(req(tok), env())).ok).toBe(false);
  });

  it("tolera 60s de skew en iat", async () => {
    const tok = await mintear({ iat: ahora() + 30, exp: ahora() + 7200 });
    expect((await verificarToken(req(tok), env())).ok).toBe(true);
  });

  it("revoca por jti", async () => {
    const tok = await mintear({ jti: "jti-malo" });
    expect(await verificarToken(req(tok), env("otro, jti-malo ,mas")))
      .toEqual({ ok: false, motivo: "token_revocado" });
  });

  it("revoca un tenant entero", async () => {
    const tok = await mintear({ tenant: "lic-mala", jti: "jti-sano" });
    expect(await verificarToken(req(tok), env("t:lic-mala")))
      .toEqual({ ok: false, motivo: "token_revocado" });
  });

  it("denylist vacia o ausente no revoca a nadie", async () => {
    const tok = await mintear();
    expect((await verificarToken(req(tok), env(""))).ok).toBe(true);
    const sinVar: Env = { TENANT_RELAY: null as any, RELEVO_PUB_KEY: TEST_PUB_B64 };
    expect((await verificarToken(req(await mintear()), sinVar)).ok).toBe(true);
  });

  it("un jti revocado no afecta a otro token del mismo tenant", async () => {
    const bueno = await mintear({ tenant: "lic-1", jti: "jti-bueno" });
    expect((await verificarToken(req(bueno), env("jti-malo"))).ok).toBe(true);
  });

  it("un token expirado Y revocado reporta expirado", async () => {
    const tok = await mintear({ iat: ahora() - 7200, exp: ahora() - 60, jti: "jti-malo" });
    expect(await verificarToken(req(tok), env("jti-malo")))
      .toEqual({ ok: false, motivo: "token_expirado" });
  });
});
