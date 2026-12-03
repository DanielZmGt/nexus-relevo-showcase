// [showcase excerpt] The test-only key pair is not published. Generate one locally, e.g.:
//   node -e "const {generateKeyPairSync}=require('crypto');const k=generateKeyPairSync('ed25519');
//            const j=k.privateKey.export({format:'jwk'});const b=s=>Buffer.from(s,'base64url');
//            console.log(b(j.x).toString('base64'), Buffer.concat([b(j.d),b(j.x)]).toString('base64'))"
// and put the public half here and in vitest.config.ts.
export const TEST_PUB_B64 = "<base64 32-byte Ed25519 test public key>";

const TEST_PRIV_B64 =
  "<base64 64-byte Ed25519 test secret key (seed || public)>";

const ALG = { name: "Ed25519" } as any;

function desB64(s: string): Uint8Array {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function aB64u(b: Uint8Array): string {
  let s = "";
  for (const x of b) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

let priv: CryptoKey | null = null;
let contador = 0;

async function llavePrivada(): Promise<CryptoKey> {
  if (priv) return priv;
  const sk = desB64(TEST_PRIV_B64);
  priv = await crypto.subtle.importKey(
    "jwk",
    { kty: "OKP", crv: "Ed25519", d: aB64u(sk.slice(0, 32)), x: aB64u(sk.slice(32)) },
    ALG,
    false,
    ["sign"]
  );
  return priv;
}

export interface OpcionesToken {
  tenant?: string;
  caja?: string;
  iat?: number;
  exp?: number;
  jti?: string;
  v?: number;
}

export async function mintear(o: OpcionesToken = {}): Promise<string> {
  const ahora = Math.floor(Date.now() / 1000);
  contador += 1;
  const payload = {
    v: o.v ?? 1,
    t: o.tenant ?? "tenantX",
    c: o.caja ?? "C1",
    iat: o.iat ?? ahora,
    exp: o.exp ?? ahora + 3600,
    jti: o.jti ?? `jti-${ahora}-${contador}`,
  };
  const B = aB64u(new TextEncoder().encode(JSON.stringify(payload)));
  const sig = await crypto.subtle.sign(
    ALG,
    await llavePrivada(),
    new TextEncoder().encode("nx-relevo-v1." + B)
  );
  return B + "." + aB64u(new Uint8Array(sig));
}

export async function bearer(caja = "C1", tenant = "tenantX"): Promise<string> {
  return "Bearer " + (await mintear({ caja, tenant }));
}
