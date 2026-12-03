import { describe, it, expect } from "vitest";
import auth from "../src/auth.ts?raw";
import index from "../src/index.ts?raw";
import relay from "../src/tenant-relay.ts?raw";

const FUENTES = [
  ["auth", auth],
  ["index", index],
  ["tenant-relay", relay],
] as const;

describe("el stub no existe en src", () => {
  it("ningun fuente contiene el literal test-token", () => {
    for (const [nombre, txt] of FUENTES) {
      expect(`${nombre}:${txt.includes("test-token")}`).toBe(`${nombre}:false`);
    }
  });

  it("auth.ts no contiene una rama de bypass por entorno", () => {
    expect(auth).not.toMatch(/NODE_ENV|ENTORNO|BYPASS|DEV_/);
  });

  it("auth.ts verifica con crypto.subtle, no con una expresion regular sobre el token", () => {
    expect(auth.includes("crypto.subtle.verify")).toBe(true);
  });
});
