import { SELF } from "cloudflare:test";
import { describe, it, expect } from "vitest";
import { bearer } from "./helpers/token";

async function push(caja: string, eventos: unknown[]) {
  return (await SELF.fetch("https://relevo.test/eventos", {
    method: "POST",
    headers: { Authorization: await bearer(caja, "tenantS"), "Content-Type": "application/json" },
    body: JSON.stringify({ eventos }),
  })).json();
}
async function pullRaw(caja: string, query: string): Promise<any[]> {
  return (await SELF.fetch(`https://relevo.test/eventos?${query}`, {
    headers: { Authorization: await bearer(caja, "tenantS") },
  })).json();
}

describe("anti-spoof de caja (el __caja del cliente no gobierna)", () => {
  it("un cliente no puede avanzar el watermark de otra caja inyectando __caja", async () => {
    await push("C1", [
      { uid: "C1-1", entidad: "ventas", op: "insert", lclock: 1, fecha_wall: "t", origen_caja: "C1", blob: "v1" },
    ]);

    await pullRaw("C2", "desde=1&__caja=C1");

    const feedC1 = await pullRaw("C1", "desde=0");
    expect(feedC1.map((e) => e.uid)).toEqual(["C1-1"]);
  });
});
