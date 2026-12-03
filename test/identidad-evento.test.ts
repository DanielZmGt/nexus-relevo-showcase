import { SELF } from "cloudflare:test";
import { describe, it, expect } from "vitest";
import { bearer } from "./helpers/token";

async function push(caja: string, eventos: unknown[], tenant = "tenantID") {
  const res = await SELF.fetch("https://relevo.test/eventos", {
    method: "POST",
    headers: { Authorization: await bearer(caja, tenant), "Content-Type": "application/json" },
    body: JSON.stringify({ eventos }),
  });
  return { status: res.status, body: (await res.json()) as any };
}

async function pull(caja: string, desde = 0, tenant = "tenantID"): Promise<any[]> {
  return (await SELF.fetch(`https://relevo.test/eventos?desde=${desde}`, {
    headers: { Authorization: await bearer(caja, tenant) },
  })).json();
}

describe("identidad de evento — fixes adversarial review", () => {

  it("origen_caja se toma del token, no del body", async () => {
    await push("C2", [
      { uid: "C2-1", entidad: "ventas", op: "insert", lclock: 1, fecha_wall: "t", origen_caja: "C1", blob: "x" },
    ]);

    const feed = await pull("C2");
    const ev = feed.find((e: any) => e.uid === "C2-1");
    expect(ev).toBeDefined();
    expect(ev.origen_caja).toBe("C2");
  });

  it("una caja no puede ocupar el uid de otra: se rechaza y el evento real sobrevive", async () => {
    const impostor = await push("C2", [
      { uid: "C1-99", entidad: "ventas", op: "insert", lclock: 1, fecha_wall: "t", origen_caja: "C2", blob: "impostor" },
    ]);
    expect(impostor.status).toBe(400);
    expect(impostor.body.error).toBe("uid_ajeno");

    const real = await push("C1", [
      { uid: "C1-99", entidad: "ventas", op: "insert", lclock: 1, fecha_wall: "t", origen_caja: "C1", blob: "real" },
    ]);
    expect(real.status).toBe(200);

    const feed = await pull("C1");
    const filas = feed.filter((e: any) => e.uid === "C1-99");
    expect(filas.length).toBe(1);
    expect(filas[0].blob).toBe("real");
    expect(filas[0].origen_caja).toBe("C1");
  });

  it("uid propio sigue deduplicando", async () => {
    const r1 = await push("C1", [
      { uid: "C1-5", entidad: "ventas", op: "insert", lclock: 1, fecha_wall: "t", origen_caja: "C1", blob: "a" },
    ]);
    const r2 = await push("C1", [
      { uid: "C1-5", entidad: "ventas", op: "insert", lclock: 1, fecha_wall: "t", origen_caja: "C1", blob: "a" },
    ]);

    expect(r1.body["C1-5"]).toBe(r2.body["C1-5"]);
  });
});
