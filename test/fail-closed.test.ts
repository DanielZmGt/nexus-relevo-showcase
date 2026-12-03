import { describe, it, expect } from "vitest";
import { verificarToken, type Env } from "../src/auth";
import { mintear, TEST_PUB_B64 } from "./helpers/token";

function req(tok: string): Request {
  return new Request("https://relevo.test/eventos", { headers: { Authorization: `Bearer ${tok}` } });
}

describe("fail-closed", () => {
  it("sin RELEVO_PUB_KEY rechaza incluso un token bien firmado", async () => {
    const sin: Env = { TENANT_RELAY: null as any };
    expect((await verificarToken(req(await mintear()), sin)).ok).toBe(false);
  });

  it("con RELEVO_PUB_KEY vacia rechaza", async () => {
    const vacia: Env = { TENANT_RELAY: null as any, RELEVO_PUB_KEY: "   " };
    expect((await verificarToken(req(await mintear()), vacia)).ok).toBe(false);
  });

  it("con RELEVO_PUB_KEY basura rechaza", async () => {
    const mala: Env = { TENANT_RELAY: null as any, RELEVO_PUB_KEY: "no-es-base64-de-32-bytes" };
    expect((await verificarToken(req(await mintear()), mala)).ok).toBe(false);
  });

  it("con una publica valida pero distinta rechaza", async () => {
    const otro = (await crypto.subtle.generateKey(
      { name: "Ed25519" } as any, true, ["sign", "verify"]
    )) as CryptoKeyPair;
    const raw = new Uint8Array(await crypto.subtle.exportKey("raw", otro.publicKey));
    let s = "";
    for (const x of raw) s += String.fromCharCode(x);
    const ajena: Env = { TENANT_RELAY: null as any, RELEVO_PUB_KEY: btoa(s) };
    expect(btoa(s)).not.toBe(TEST_PUB_B64);
    expect((await verificarToken(req(await mintear()), ajena)).ok).toBe(false);
  });

  it("una llave valida tras una invalida no queda envenenada por el cache", async () => {
    const mala: Env = { TENANT_RELAY: null as any, RELEVO_PUB_KEY: "basura" };
    expect((await verificarToken(req(await mintear()), mala)).ok).toBe(false);
    const buena: Env = { TENANT_RELAY: null as any, RELEVO_PUB_KEY: TEST_PUB_B64 };
    expect((await verificarToken(req(await mintear()), buena)).ok).toBe(true);
  });
});
