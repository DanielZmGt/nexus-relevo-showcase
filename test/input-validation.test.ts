import { SELF } from "cloudflare:test";
import { describe, it, expect } from "vitest";
import { bearer } from "./helpers/token";

const TENANT = "tenantV";

describe("validación de entrada del relevo", () => {
  it("POST /eventos con JSON malformado → 400", async () => {
    const r = await SELF.fetch("https://relevo.test/eventos", {
      method: "POST",
      headers: { Authorization: await bearer("C1", TENANT), "Content-Type": "application/json" },
      body: "no soy json {",
    });
    expect(r.status).toBe(400);
    await r.text();
  });

  it("POST /eventos con eventos no-arreglo → 400", async () => {
    const r = await SELF.fetch("https://relevo.test/eventos", {
      method: "POST",
      headers: { Authorization: await bearer("C1", TENANT), "Content-Type": "application/json" },
      body: JSON.stringify({ eventos: "esto no es un arreglo" }),
    });
    expect(r.status).toBe(400);
    await r.text();
  });

  it("GET /eventos con desde no numérico → 400", async () => {
    const r = await SELF.fetch("https://relevo.test/eventos?desde=abc", {
      headers: { Authorization: await bearer("C1", TENANT) },
    });
    expect(r.status).toBe(400);
    await r.text();
  });
});
