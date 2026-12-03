export interface Identidad { tenant: string; caja: string; }

export type Rechazo = "no_autorizado" | "token_expirado" | "token_revocado";

export type Resultado =
  | { ok: true; id: Identidad }
  | { ok: false; motivo: Rechazo };

export interface Env {
  TENANT_RELAY: DurableObjectNamespace;
  RELEVO_PUB_KEY?: string;
  RELEVO_DENYLIST?: string;
}

const SEPARADOR = "nx-relevo-v1.";
const ALG = { name: "Ed25519" } as any;
const RE_B64U = /^[A-Za-z0-9_-]+$/;
const RE_TENANT = /^[A-Za-z0-9_-]{1,64}$/;
const RE_CAJA = /^[A-Za-z0-9_-]{1,16}$/;
const SKEW = 60;

const NO: Resultado = { ok: false, motivo: "no_autorizado" };

let cache: { b64: string; key: CryptoKey } | null = null;

function desB64u(s: string): Uint8Array {
  const b = s.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(b + (b.length % 4 === 0 ? "" : "=".repeat(4 - (b.length % 4))));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function llavePublica(env: Env): Promise<CryptoKey | null> {
  const b64 = (env.RELEVO_PUB_KEY ?? "").trim();
  if (b64 === "") return null;
  if (cache && cache.b64 === b64) return cache.key;
  try {
    const bin = atob(b64);
    if (bin.length !== 32) return null;
    const crudo = new Uint8Array(32);
    for (let i = 0; i < 32; i++) crudo[i] = bin.charCodeAt(i);
    const key = await crypto.subtle.importKey("raw", crudo, ALG, false, ["verify"]);
    cache = { b64, key };
    return key;
  } catch {
    return null;
  }
}

export async function verificarToken(req: Request, env: Env): Promise<Resultado> {
  const auth = req.headers.get("Authorization") ?? "";
  if (!auth.startsWith("Bearer ")) return NO;

  const partes = auth.slice(7).trim().split(".");
  if (partes.length !== 2) return NO;
  const [B, S] = partes;
  if (!RE_B64U.test(B) || !RE_B64U.test(S)) return NO;

  const pub = await llavePublica(env);
  if (!pub) return NO;

  let firmaOk = false;
  try {
    const firma = desB64u(S);
    if (firma.byteLength !== 64) return NO;
    firmaOk = await crypto.subtle.verify(
      ALG, pub, firma, new TextEncoder().encode(SEPARADOR + B)
    );
  } catch {
    return NO;
  }
  if (!firmaOk) return NO;

  let p: Record<string, unknown>;
  try {
    p = JSON.parse(new TextDecoder().decode(desB64u(B)));
  } catch {
    return NO;
  }
  if (!p || typeof p !== "object") return NO;
  if (p.v !== 1) return NO;
  if (typeof p.t !== "string" || !RE_TENANT.test(p.t)) return NO;
  if (typeof p.c !== "string" || !RE_CAJA.test(p.c)) return NO;
  if (typeof p.iat !== "number" || typeof p.exp !== "number") return NO;
  if (typeof p.jti !== "string" || p.jti === "") return NO;

  const ahora = Math.floor(Date.now() / 1000);
  if (p.iat > ahora + SKEW) return NO;
  if (p.exp <= ahora) return { ok: false, motivo: "token_expirado" };

  const deny = (env.RELEVO_DENYLIST ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s !== "");
  if (deny.includes(p.jti) || deny.includes("t:" + p.t)) {
    return { ok: false, motivo: "token_revocado" };
  }

  return { ok: true, id: { tenant: p.t, caja: p.c } };
}
