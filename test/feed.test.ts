import { runInDurableObject, env } from "cloudflare:test";
import { describe, it, expect } from "vitest";

function stubDO(name: string) {
  return env.TENANT_RELAY.get(env.TENANT_RELAY.idFromName(name));
}

describe("feed", () => {
  it("sirve desde el watermark en orden y lo avanza", async () => {
    const stub = stubDO("tenant-feed");
    await runInDurableObject(stub, (inst: any) =>
      inst.append([
        { uid: "C1-1", entidad: "ventas", op: "insert", lclock: 1, fecha_wall: "t", origen_caja: "C1", blob: "b1" },
        { uid: "C1-2", entidad: "ventas", op: "insert", lclock: 2, fecha_wall: "t", origen_caja: "C1", blob: "b2" },
      ], "C1"));
    const primera = await runInDurableObject(stub, (inst: any) => inst.feed("C2", 0, 100));
    expect(primera.map((e: any) => e.sync_seq)).toEqual([1, 2]);
    expect(primera[0].blob).toBe("b1");

    await runInDurableObject(stub, (inst: any) =>
      inst.append([{ uid: "C1-3", entidad: "ventas", op: "insert", lclock: 3, fecha_wall: "t", origen_caja: "C1", blob: "b3" }], "C1"));
    const segunda = await runInDurableObject(stub, (inst: any) => inst.feed("C2", 2, 100));
    expect(segunda.map((e: any) => e.sync_seq)).toEqual([3]);
  });
});
