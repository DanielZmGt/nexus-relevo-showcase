import { DurableObject } from "cloudflare:workers";

export interface EventoIn {
  uid: string;
  entidad: string;
  op: string;
  lclock: number;
  fecha_wall: string;
  origen_caja: string;
  blob: string;
}

export class TenantRelay extends DurableObject {
  private inicializado = false;

  private ensureSchema() {
    if (this.inicializado) return;
    this.ctx.storage.sql.exec(`
      CREATE TABLE IF NOT EXISTS eventos (
        sync_seq INTEGER PRIMARY KEY AUTOINCREMENT,
        uid TEXT UNIQUE NOT NULL,
        entidad TEXT NOT NULL,
        op TEXT NOT NULL,
        lclock INTEGER NOT NULL,
        fecha_wall TEXT NOT NULL,
        origen_caja TEXT NOT NULL,
        blob TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS watermarks (
        caja_id TEXT PRIMARY KEY,
        seq INTEGER NOT NULL DEFAULT 0
      );
    `);
    this.inicializado = true;
  }

  append(eventos: EventoIn[], cajaAuth: string): Record<string, number> {
    this.ensureSchema();
    const out: Record<string, number> = {};
    for (const ev of eventos) {
      const ya = this.ctx.storage.sql
        .exec("SELECT sync_seq FROM eventos WHERE uid = ?", ev.uid)
        .toArray();
      if (ya.length > 0) {
        out[ev.uid] = Number(ya[0].sync_seq);
        continue;
      }
      const res = this.ctx.storage.sql.exec(
        "INSERT INTO eventos (uid, entidad, op, lclock, fecha_wall, origen_caja, blob) VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING sync_seq",
        ev.uid, ev.entidad, ev.op, ev.lclock, ev.fecha_wall, cajaAuth, ev.blob
      ).toArray();
      out[ev.uid] = Number(res[0].sync_seq);
    }
    return out;
  }

  feed(cajaId: string, desde: number, limite: number): Record<string, unknown>[] {
    this.ensureSchema();
    this.ctx.storage.sql.exec(
      "INSERT INTO watermarks (caja_id, seq) VALUES (?, ?) ON CONFLICT(caja_id) DO UPDATE SET seq = MAX(seq, excluded.seq)",
      cajaId, desde
    );
    return this.ctx.storage.sql.exec(
      "SELECT sync_seq, uid, entidad, op, lclock, fecha_wall, origen_caja, blob FROM eventos WHERE sync_seq > ? ORDER BY sync_seq ASC LIMIT ?",
      desde, limite
    ).toArray();
  }

  podar(): number {
    this.ensureSchema();
    const cajas = this.ctx.storage.sql.exec("SELECT COUNT(*) AS n, MIN(seq) AS m FROM watermarks").toArray();
    const n = Number(cajas[0].n);
    if (n === 0) return 0;
    const minSeq = Number(cajas[0].m);
    const res = this.ctx.storage.sql.exec("DELETE FROM eventos WHERE sync_seq <= ?", minSeq);
    return res.rowsWritten ?? 0;
  }

  private registrarCajaActiva(cajaId: string) {
    this.ctx.storage.sql.exec(
      "INSERT INTO watermarks (caja_id, seq) VALUES (?, 0) ON CONFLICT(caja_id) DO NOTHING",
      cajaId
    );
  }

  async fetch(req: Request): Promise<Response> {
    const url = new URL(req.url);
    const ruta = decodeURIComponent(url.pathname).replace(/^\/+/, "");
    const caja = url.searchParams.get("__caja") ?? "";
    const j = (x: unknown, s = 200) => new Response(JSON.stringify(x), { status: s, headers: { "Content-Type": "application/json" } });

    this.ensureSchema();
    if (caja !== "") {
      this.registrarCajaActiva(caja);
    }

    if (req.method === "POST" && ruta === "provision") {
      return j({ ok: true });
    }
    if (req.method === "POST" && ruta === "eventos") {
      let body: unknown;
      try {
        body = await req.json();
      } catch {
        return j({ error: "json_invalido" }, 400);
      }
      const eventos = (body as { eventos?: unknown } | null)?.eventos;
      if (!Array.isArray(eventos)) {
        return j({ error: "eventos_debe_ser_arreglo" }, 400);
      }
      const prefijo = caja + "-";
      for (const ev of eventos) {
        const uid = (ev as { uid?: unknown } | null)?.uid;
        if (caja === "" || typeof uid !== "string" || !uid.startsWith(prefijo)) {
          return j({ error: "uid_ajeno" }, 400);
        }
      }
      return j(this.append(eventos as EventoIn[], caja));
    }
    if (req.method === "GET" && ruta === "eventos") {
      const desde = Number(url.searchParams.get("desde") ?? "0");
      if (!Number.isFinite(desde) || desde < 0) {
        return j({ error: "desde_invalido" }, 400);
      }
      const feed = this.feed(caja, desde, 500);
      this.podar();
      return j(feed);
    }
    return j({ error: "ruta_desconocida" }, 404);
  }
}
