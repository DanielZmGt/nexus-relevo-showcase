import { SELF } from "cloudflare:test";
import { describe, it, expect } from "vitest";
import { bearer } from "./helpers/token";

const T = "tenantUID";

async function push(caja: string, eventos: unknown[]) {
  const r = await SELF.fetch("https://relevo.test/eventos", {
    method: "POST",
    headers: { Authorization: await bearer(caja, T), "Content-Type": "application/json" },
    body: JSON.stringify({ eventos }),
  });
  return { status: r.status, body: (await r.json()) as any };
}
async function pull(caja: string, desde = 0): Promise<any[]> {
  return (await SELF.fetch(`https://relevo.test/eventos?desde=${desde}`, {
    headers: { Authorization: await bearer(caja, T) },
  })).json();
}
function ev(uid: string, origen: string, blob = "b") {
  return { uid, entidad: "ventas", op: "insert", lclock: 1, fecha_wall: "t", origen_caja: origen, blob };
}

describe("contrato del uid con el POS", () => {
  it("el feed devuelve el uid EXACTAMENTE como se envio", async () => {
    await push("C1", [ev("C1-1", "C1")]);
    const feed = await pull("C2", 0);
    expect(feed.map((e) => e.uid)).toEqual(["C1-1"]);
  });

  it("la caja de origen reconoce su propio evento al jalarlo de vuelta", async () => {
    await push("C3", [ev("C3-7", "C3")]);
    const propio = (await pull("C3", 0)).find((e) => e.uid === "C3-7");
    expect(propio).toBeDefined();
    expect(propio.origen_caja).toBe("C3");
  });

  it("rechaza el lote si un uid no pertenece a la caja autenticada", async () => {
    const r = await push("C4", [ev("C5-1", "C4")]);
    expect(r.status).toBe(400);
    expect(r.body.error).toBe("uid_ajeno");
  });

  it("un uid ajeno no entra ni siquiera acompanado de uno propio", async () => {
    const r = await push("C6", [ev("C6-1", "C6"), ev("C7-1", "C6")]);
    expect(r.status).toBe(400);
    const feed = await pull("C8", 0);
    expect(feed.some((e) => e.uid === "C6-1")).toBe(false);
  });

  it("origen_caja sale del token aunque el cuerpo mienta", async () => {
    await push("C9", [ev("C9-1", "C1")]);
    const fila = (await pull("C9", 0)).find((e) => e.uid === "C9-1");
    expect(fila.origen_caja).toBe("C9");
  });

  it("una caja larga no puede invadir el namespace de otra por prefijo", async () => {
    const r = await push("C1", [ev("C12-1", "C1")]);
    expect(r.status).toBe(400);
  });
});
