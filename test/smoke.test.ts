import { env, SELF } from "cloudflare:test";
import { describe, it, expect } from "vitest";

describe("relevo smoke", () => {
  it("responde 401 sin Authorization", async () => {
    const res = await SELF.fetch("https://relevo.test/eventos?desde=0");
    expect(res.status).toBe(401);
  });
});
