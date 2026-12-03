import { runInDurableObject, env } from "cloudflare:test";
import { describe, it, expect } from "vitest";

function stubDO(name: string) {
  return env.TENANT_RELAY.get(env.TENANT_RELAY.idFromName(name));
}

describe("poda", () => {
  it("borra solo lo que TODAS las cajas confirmaron (su desde)", async () => {
    const stub = stubDO("tenant-poda");
    await runInDurableObject(stub, (inst: any) =>
      inst.append([
        { uid: "C1-1", entidad: "ventas", op: "insert", lclock: 1, fecha_wall: "t", origen_caja: "C1", blob: "b1" },
        { uid: "C1-2", entidad: "ventas", op: "insert", lclock: 2, fecha_wall: "t", origen_caja: "C1", blob: "b2" },
        { uid: "C1-3", entidad: "ventas", op: "insert", lclock: 3, fecha_wall: "t", origen_caja: "C1", blob: "b3" },
      ], "C1"));
    await runInDurableObject(stub, (inst: any) => inst.feed("C2", 3, 100)); // C2 confirma hasta 3
    await runInDurableObject(stub, (inst: any) => inst.feed("C3", 2, 100)); // C3 confirma hasta 2

    const borradas = await runInDurableObject(stub, (inst: any) => inst.podar());
    expect(borradas).toBe(2); // min(3,2)=2 → borra seq 1 y 2

    const quedan = await runInDurableObject(stub, (inst: any) => inst.feed("C4", 0, 100));
    expect(quedan.map((e: any) => e.sync_seq)).toEqual([3]);
  });

  it("no poda si no hay cajas registradas", async () => {
    const stub = stubDO("tenant-poda-vacio");
    await runInDurableObject(stub, (inst: any) =>
      inst.append([{ uid: "C1-1", entidad: "ventas", op: "insert", lclock: 1, fecha_wall: "t", origen_caja: "C1", blob: "b1" }], "C1"));
    const borradas = await runInDurableObject(stub, (inst: any) => inst.podar());
    expect(borradas).toBe(0);
  });
});
