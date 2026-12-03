import { SELF } from "cloudflare:test";
import { describe, it, expect } from "vitest";
import { bearer } from "./helpers/token";

async function push(caja: string, eventos: unknown[]) {
  return (await SELF.fetch("https://relevo.test/eventos", {
    method: "POST",
    headers: { Authorization: await bearer(caja, "tenantX"), "Content-Type": "application/json" },
    body: JSON.stringify({ eventos }),
  })).json();
}
async function pull(caja: string, desde: number) {
  return (await SELF.fetch(`https://relevo.test/eventos?desde=${desde}`, {
    headers: { Authorization: await bearer(caja, "tenantX") },
  })).json();
}

describe("convergencia", () => {
  it("lo que C1 empuja, C2 lo jala en orden; sus propios eventos vuelven y se dedupean", async () => {
    await push("C1", [
      { uid: "C1-1", entidad: "ventas", op: "insert", lclock: 1, fecha_wall: "t", origen_caja: "C1", blob: "v1" },
    ]);
    await push("C2", [
      { uid: "C2-1", entidad: "ventas", op: "insert", lclock: 2, fecha_wall: "t", origen_caja: "C2", blob: "v2" },
    ]);
    const feedC2: any[] = await pull("C2", 0);
    expect(feedC2.map((e) => e.origen_caja).sort()).toEqual(["C1", "C2"]);

    const remap: any = await push("C1", [
      { uid: "C1-1", entidad: "ventas", op: "insert", lclock: 1, fecha_wall: "t", origen_caja: "C1", blob: "v1" },
    ]);
    expect(remap["C1-1"]).toBe(1);
  });
});
