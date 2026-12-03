# Nexus Relevo — sync relay for multi-register stores (excerpt)

Nexus POS runs offline-first on each cash register of a store. When a store has several
registers, they need to see each other's sales, stock moves and payments. Relevo is the small
cloud piece that makes that possible: a Cloudflare Worker with one Durable Object per tenant
(store) that puts every sync event in a single total order, stores it until every register has
it, and hands it out. It never understands the business data: event payloads are encrypted
end to end on the registers, and the relay only sees the metadata it needs to order and
deduplicate.

## My role

Sole developer: protocol design, implementation, tests and deployment.

## Tech stack

- TypeScript (strict)
- Cloudflare Workers and Durable Objects with SQLite storage (`new_sqlite_classes`, which runs on
  the free plan)
- Web Crypto (`crypto.subtle`) Ed25519 signature verification
- Vitest on the real Workers runtime (`@cloudflare/vitest-pool-workers` / Miniflare), no
  Cloudflare account needed to run the tests
- Wrangler for local dev and deploy (`npm run deploy` runs tests and typecheck first)

## Architecture

```mermaid
sequenceDiagram
  participant C1 as Register C1
  participant W as Worker (stateless)
  participant DO as Durable Object<br/>(one per tenant, SQLite)
  participant C2 as Register C2

  C1->>W: POST /eventos  Bearer token (Ed25519)
  W->>W: verify signature, expiry, denylist<br/>tenant + register come from the token
  W->>DO: forward to idFromName(tenant)<br/>with the authenticated register id
  DO->>DO: dedup by uid, assign sync_seq (AUTOINCREMENT)
  DO-->>C1: { uid: sync_seq }
  C2->>W: GET /eventos?desde=N  Bearer token
  W->>DO: forward
  DO->>DO: watermark[C2] = max(watermark, N)
  DO-->>C2: events with sync_seq > N, in order (max 500)
  DO->>DO: prune events every registered register has confirmed
```

| Route | Effect |
|---|---|
| `POST /provision` | Registers the register (watermark 0) and creates the schema |
| `POST /eventos` `{eventos:[…]}` | Append with dedup; answers `{uid: sync_seq}` |
| `GET /eventos?desde=<seq>` | Ordered feed after `desde`; `desde` doubles as the register's confirmation; prunes |

The event payload (`blob`) is encrypted on the registers with a per-store secret
(XChaCha20-Poly1305). The relay stores it as an opaque string next to plain metadata: `uid`,
`entidad`, `op`, `lclock`, `fecha_wall`, `origen_caja`, `sync_seq`.

## Notable problems solved

1. **Total order without locks or consensus.** One Durable Object per tenant is a single writer,
   so a SQLite `AUTOINCREMENT` column gives every event a monotonic `sync_seq` with no
   coordination between registers. `src/tenant-relay.ts`, `test/append.test.ts`.
2. **Safe retries.** Events carry a client-generated `uid`; sending the same `uid` again returns
   the original `sync_seq` instead of creating a duplicate, so a register can resend a batch after
   a timeout without thinking about it. `src/tenant-relay.ts`, `test/convergencia.test.ts`.
3. **Acknowledgement folded into the read.** A register's `desde` is both the read cursor and
   its confirmation of what it already persisted. The watermark only moves forward
   (`MAX(seq, excluded.seq)`), so an old or replayed request cannot roll it back.
   `src/tenant-relay.ts`, `test/feed.test.ts`.
4. **Bounded storage.** Events are deleted once every registered register's watermark has
   passed them. A register that pushed but has not pulled yet holds pruning back.
   `test/poda.test.ts`, `test/poda-activas.test.ts`.
5. **Identity only from the token.** The Worker verifies an Ed25519-signed bearer token
   (domain-separated signing input, version, expiry with 60 s clock skew, denylist by token id or
   by whole tenant) and derives tenant and register from it. Any `__caja` the client puts in the
   query string is overwritten, `origen_caja` is taken from the token rather than the body, and a
   register can only append events whose `uid` starts with its own id. Distinct 401 reasons
   (`no_autorizado`, `token_expirado`, `token_revocado`) let the POS tell the operator why sync
   stopped. `src/auth.ts`, `src/index.ts`, `test/caja-spoof.test.ts`,
   `test/identidad-evento.test.ts`, `test/auth-vigencia.test.ts`.
6. **Fail closed.** With no public key configured the Worker authenticates nobody. A test reads
   the source files to make sure no test bypass or environment switch ever ships in `src/`.
   `test/fail-closed.test.ts`, `test/sin-stub.test.ts`.

## What's in this excerpt / what's left out

Included: all of `src/`, almost all tests, `wrangler.toml`, `package.json`, `tsconfig.json` and
`vitest.config.ts`.

Left out: licensing, deployment secrets and customer-specific code are omitted. Token issuance
and key custody live outside this repo. Key material is replaced with placeholders: the
production public key in `wrangler.toml` is empty, and the test key pair in
`test/helpers/token.ts` and `vitest.config.ts` must be generated locally (instructions in that
file) before the tests run. A cross-language test that checks tokens minted by the PHP side was
left out because it embeds a signed fixture.

Known open items in the original: evicting a register that stays offline for good (today it
holds pruning back indefinitely) and rate limiting in the Worker.

## Resumen en español

Relevo es el servicio en la nube que sincroniza varias cajas de una misma tienda de Nexus POS.
Es un Cloudflare Worker con un Durable Object por tienda: asigna a cada evento un número de
secuencia monótono, descarta duplicados por `uid`, entrega los eventos en orden a partir de la
marca de agua de cada caja y borra los que ya confirmaron todas. Nunca lee el contenido: los
datos viajan cifrados de extremo a extremo y el relevo solo ve la metadata necesaria para
ordenar. Las peticiones se autentican con tokens firmados con Ed25519, y la tienda y la caja
salen del token, nunca de lo que mande el cliente. Lo desarrollé yo solo. Las llaves, la emisión
de tokens y el sistema de licencias no se incluyen.

Curated excerpt of a private codebase, shared for portfolio review. © Daniel Zamudio. All rights reserved.
