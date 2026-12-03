import { SELF } from "cloudflare:test";
import { describe, it, expect } from "vitest";
import { bearer } from "./helpers/token";

async function push(caja: string, eventos: unknown[]) {
  return (await SELF.fetch("https://relevo.test/eventos", {
    method: "POST",
    headers: { Authorization: await bearer(caja, "tenantP"), "Content-Type": "application/json" },
    body: JSON.stringify({ eventos }),
  })).json();
}
async function pull(caja: string, desde: number): Promise<any[]> {
  return (await SELF.fetch(`https://relevo.test/eventos?desde=${desde}`, {
    headers: { Authorization: await bearer(caja, "tenantP") },
  })).json();
}

describe("poda sobre cajas activas (invariante spec §8)", () => {
  it("una caja activa que empujó frena la poda hasta que ella también jala", async () => {
    await push("C1", [
      { uid: "C1-1", entidad: "ventas", op: "insert", lclock: 1, fecha_wall: "t", origen_caja: "C1", blob: "v1" },
    ]);

    await pull("C2", 0);
    const held = await pull("C1", 0);
    expect(held.map((e) => e.uid)).toEqual(["C1-1"]);

    await pull("C2", 1);
    await pull("C1", 1);
    const tarde = await pull("C3", 0);
    expect(tarde).toEqual([]);
  });
});
