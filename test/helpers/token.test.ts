import { describe, it, expect } from "vitest";
import { mintear, TEST_PUB_B64 } from "./token";

function desB64(s: string): Uint8Array {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
function desB64u(s: string): Uint8Array {
  const b = s.replace(/-/g, "+").replace(/_/g, "/");
  return desB64(b + (b.length % 4 === 0 ? "" : "=".repeat(4 - (b.length % 4))));
}

describe("helper de tokens", () => {
  it("mintea un token cuya firma valida contra la publica de prueba", async () => {
    const tok = await mintear({ tenant: "tenantH", caja: "C7" });
    const [B, S] = tok.split(".");
    expect(B).toBeTruthy();
    expect(S).toBeTruthy();

    const pub = await crypto.subtle.importKey(
      "raw", desB64(TEST_PUB_B64), { name: "Ed25519" } as any, false, ["verify"]
    );
    const ok = await crypto.subtle.verify(
      { name: "Ed25519" } as any, pub, desB64u(S),
      new TextEncoder().encode("nx-relevo-v1." + B)
    );
    expect(ok).toBe(true);

    const p = JSON.parse(new TextDecoder().decode(desB64u(B)));
    expect(p.t).toBe("tenantH");
    expect(p.c).toBe("C7");
    expect(p.v).toBe(1);
    expect(p.exp).toBeGreaterThan(p.iat);
  });

  it("dos minteos producen jti distintos", async () => {
    const a = JSON.parse(new TextDecoder().decode(desB64u((await mintear()).split(".")[0])));
    const b = JSON.parse(new TextDecoder().decode(desB64u((await mintear()).split(".")[0])));
    expect(a.jti).not.toBe(b.jti);
  });
});
