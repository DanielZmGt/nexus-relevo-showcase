import { SELF } from "cloudflare:test";
import { describe, it, expect } from "vitest";
import { bearer } from "./helpers/token";

async function post(path: string, body: unknown) {
  return SELF.fetch(`https://relevo.test${path}`, {
    method: "POST",
    headers: { Authorization: await bearer("C1", "tenantA"), "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("http", () => {
  it("POST /eventos asigna seq y GET /eventos los devuelve en orden", async () => {
    const rp = await post("/eventos", {
      eventos: [
        { uid: "C1-1", entidad: "ventas", op: "insert", lclock: 1, fecha_wall: "t", origen_caja: "C1", blob: "b1" },
        { uid: "C1-2", entidad: "ventas", op: "insert", lclock: 2, fecha_wall: "t", origen_caja: "C1", blob: "b2" },
      ],
    });
    expect(rp.status).toBe(200);
    const mapa = await rp.json();
    expect(mapa).toEqual({ "C1-1": 1, "C1-2": 2 });

    const rg = await SELF.fetch("https://relevo.test/eventos?desde=0", {
      headers: { Authorization: await bearer("C1", "tenantA") },
    });
    expect(rg.status).toBe(200);
    const feed = await rg.json();
    expect(feed.map((e: any) => e.sync_seq)).toEqual([1, 2]);
  });

  it("rechaza token inválido con 401", async () => {
    const r = await SELF.fetch("https://relevo.test/eventos?desde=0", {
      headers: { Authorization: "Bearer basura" },
    });
    expect(r.status).toBe(401);
    await r.text();
  });
});
