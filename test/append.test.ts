import { runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:test";
import { describe, it, expect } from "vitest";

function stubDO() {
  const id = env.TENANT_RELAY.idFromName("tenant-A");
  return env.TENANT_RELAY.get(id);
}

describe("append", () => {
  it("asigna sync_seq monótono y dedup por uid", async () => {
    const stub = stubDO();
    const r1 = await runInDurableObject(stub, (inst: any) =>
      inst.append([
        { uid: "C1-1", entidad: "ventas", op: "insert", lclock: 5, fecha_wall: "2026-01-01 00:00:00", origen_caja: "C1", blob: "opaco1" },
        { uid: "C1-2", entidad: "pagos_ventas", op: "insert", lclock: 6, fecha_wall: "2026-01-01 00:00:01", origen_caja: "C1", blob: "opaco2" },
      ], "C1"));
    expect(r1).toEqual({ "C1-1": 1, "C1-2": 2 });

    const r2 = await runInDurableObject(stub, (inst: any) =>
      inst.append([
        { uid: "C1-2", entidad: "pagos_ventas", op: "insert", lclock: 6, fecha_wall: "2026-01-01 00:00:01", origen_caja: "C1", blob: "opaco2" },
        { uid: "C1-3", entidad: "ventas", op: "insert", lclock: 7, fecha_wall: "2026-01-01 00:00:02", origen_caja: "C1", blob: "opaco3" },
      ], "C1"));
    expect(r2["C1-2"]).toBe(2);
    expect(r2["C1-3"]).toBe(3);
  });
});
