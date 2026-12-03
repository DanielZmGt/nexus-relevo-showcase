import { cloudflareTest } from "@cloudflare/vitest-pool-workers";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [
    cloudflareTest({
      wrangler: { configPath: "./wrangler.toml" },
      miniflare: {
        bindings: {
          RELEVO_PUB_KEY: "<base64 Ed25519 test public key — see test/helpers/token.ts>",
          RELEVO_DENYLIST: "",
        },
      },
    }),
  ],
});
