import type { PGlite } from "@electric-sql/pglite";
import { PREVIEW_USER_ID } from "./schema.ts";

// A stand-in for the Supabase client that answers the app's calls from an in-browser Postgres
// (PGlite) holding the real schema. It speaks the part of the supabase-js query API this app
// uses: select with filters, order, limit and range; insert, upsert, update and delete with
// returning rows; one level of embedded relations; rpc; plus stubs for auth, storage and functions.

type Err = { message: string; code?: string; details?: string; hint?: string };
type Result = { data: unknown; error: Err | null; count?: number | null; status: number; statusText: string };
type GetDb = () => Promise<PGlite>;

const q = (s: string) => '"' + s.replace(/"/g, '""') + '"';
const fail = (message: string, code = "PREVIEW"): Result => ({ data: null, error: { message, code }, count: null, status: 400, statusText: "Bad Request" });
const ok = (data: unknown, count: number | null = null): Result => ({ data, error: null, count, status: 200, statusText: "OK" });

/** Splits on commas that are not inside parentheses. */
function splitTop(s: string): string[] {
  const out: string[] = []; let depth = 0, cur = "";
  for (const ch of s) {
    if (ch === "(") depth++;
    if (ch === ")") depth--;
    if (ch === "," && depth === 0) { out.push(cur.trim()); cur = ""; } else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

const singular = (t: string) => (t.endsWith("ies") ? t.slice(0, -3) + "y" : t.endsWith("s") ? t.slice(0, -1) : t);

class Query implements PromiseLike<Result> {
  private where: string[] = [];
  private params: unknown[] = [];
  private orders: string[] = [];
  private lim?: number;
  private off?: number;
  private mode: "many" | "single" | "maybe" = "many";
  private returning = false;
  private op: "select" | "insert" | "upsert" | "update" | "delete" = "select";
  private payload: unknown;
  private conflict?: string;
  private ignoreDup = false;
  private embeds: { alias: string; table: string }[] = [];
  private countWanted = false;
  private head = false;
  private throws = false;
  private getDb: GetDb;
  private client: PreviewClient;
  private table: string;

  constructor(getDb: GetDb, client: PreviewClient, table: string) {
    this.getDb = getDb; this.client = client; this.table = table;
  }

  private p(v: unknown) {
    this.params.push(v !== null && typeof v === "object" && !Array.isArray(v) && !(v instanceof Date) ? JSON.stringify(v) : v);
    return "$" + this.params.length;
  }

  select(cols = "*", opts: { count?: string; head?: boolean } = {}) {
    if (this.op !== "select") this.returning = true;
    this.countWanted = !!opts.count; this.head = !!opts.head;
    for (const part of splitTop(cols)) {
      const m = part.match(/^(?:(\w+):)?(\w+)(?:!\w+)?\s*\(/);
      if (m) this.embeds.push({ alias: m[1] ?? m[2], table: m[2] });
    }
    return this;
  }
  insert(values: unknown, opts: { defaultToNull?: boolean } = {}) { void opts; this.op = "insert"; this.payload = values; return this; }
  upsert(values: unknown, opts: { onConflict?: string; ignoreDuplicates?: boolean } = {}) {
    this.op = "upsert"; this.payload = values; this.conflict = opts.onConflict; this.ignoreDup = !!opts.ignoreDuplicates; return this;
  }
  update(values: unknown) { this.op = "update"; this.payload = values; return this; }
  delete() { this.op = "delete"; return this; }

  private cmp(col: string, sql: string, v: unknown) { this.where.push(`${q(col)} ${sql} ${this.p(v)}`); return this; }
  eq(col: string, v: unknown) { return v === null ? this.is(col, null) : this.cmp(col, "=", v); }
  neq(col: string, v: unknown) { return this.cmp(col, "<>", v); }
  gt(col: string, v: unknown) { return this.cmp(col, ">", v); }
  gte(col: string, v: unknown) { return this.cmp(col, ">=", v); }
  lt(col: string, v: unknown) { return this.cmp(col, "<", v); }
  lte(col: string, v: unknown) { return this.cmp(col, "<=", v); }
  like(col: string, v: string) { return this.cmp(col, "like", v); }
  ilike(col: string, v: string) { return this.cmp(col, "ilike", v); }
  is(col: string, v: null | boolean) { this.where.push(`${q(col)} is ${v === null ? "null" : v ? "true" : "false"}`); return this; }
  in(col: string, vs: unknown[]) {
    if (!vs.length) { this.where.push("false"); return this; }
    this.where.push(`${q(col)} in (${vs.map((v) => this.p(v)).join(",")})`); return this;
  }
  contains(col: string, v: unknown) { this.where.push(`${q(col)} @> ${this.p(Array.isArray(v) ? v : JSON.stringify(v))}`); return this; }
  match(obj: Record<string, unknown>) { for (const [k, v] of Object.entries(obj)) this.eq(k, v); return this; }
  not(col: string, op: string, v: unknown) { this.where.push(`not (${this.expr(col, op, v)})`); return this; }
  filter(col: string, op: string, v: unknown) { this.where.push(this.expr(col, op, v)); return this; }
  /** PostgREST's or=(a.eq.1,b.is.null) syntax, one level deep. */
  or(spec: string) {
    const parts = splitTop(spec).map((part) => {
      const [col, op, ...rest] = part.split(".");
      return this.expr(col, op, rest.join("."));
    });
    this.where.push(`(${parts.join(" or ")})`); return this;
  }
  private expr(col: string, op: string, v: unknown): string {
    const c = q(col);
    const lit = (x: unknown) => (x === "null" ? null : x === "true" ? true : x === "false" ? false : x);
    switch (op) {
      case "is": { const x = lit(v); return `${c} is ${x === null ? "null" : x ? "true" : "false"}`; }
      case "eq": return `${c} = ${this.p(v)}`;
      case "neq": return `${c} <> ${this.p(v)}`;
      case "gt": return `${c} > ${this.p(v)}`;
      case "gte": return `${c} >= ${this.p(v)}`;
      case "lt": return `${c} < ${this.p(v)}`;
      case "lte": return `${c} <= ${this.p(v)}`;
      case "like": return `${c} like ${this.p(String(v).replace(/\*/g, "%"))}`;
      case "ilike": return `${c} ilike ${this.p(String(v).replace(/\*/g, "%"))}`;
      case "in": {
        const list = Array.isArray(v) ? v : String(v).replace(/^\(|\)$/g, "").split(",").map((s) => s.trim().replace(/^"|"$/g, ""));
        return list.length ? `${c} in (${list.map((x) => this.p(x)).join(",")})` : "false";
      }
      default: throw new Error(`Preview mode does not support the "${op}" filter yet.`);
    }
  }
  order(col: string, opts: { ascending?: boolean; nullsFirst?: boolean } = {}) {
    const asc = opts.ascending !== false;
    const nullsFirst = opts.nullsFirst ?? !asc;
    this.orders.push(`${q(col)} ${asc ? "asc" : "desc"} nulls ${nullsFirst ? "first" : "last"}`); return this;
  }
  limit(n: number) { this.lim = n; return this; }
  range(from: number, to: number) { this.off = from; this.lim = to - from + 1; return this; }
  single() { this.mode = "single"; return this; }
  maybeSingle() { this.mode = "maybe"; return this; }
  throwOnError() { this.throws = true; return this; }
  abortSignal() { return this; }
  returns() { return this; }

  then<A = Result, B = never>(onOk?: ((r: Result) => A | PromiseLike<A>) | null, onErr?: ((e: unknown) => B | PromiseLike<B>) | null): PromiseLike<A | B> {
    return this.run().then((r) => { if (this.throws && r.error) throw new Error(r.error.message); return r; }).then(onOk, onErr);
  }

  private async run(): Promise<Result> {
    try {
      const db = await this.getDb();
      const T = "public." + q(this.table);
      const where = this.where.length ? " where " + this.where.join(" and ") : "";
      const embeds = await this.embedSql(db);
      let sql: string;
      if (this.op === "select") {
        sql = `select t.*${embeds} from ${T} t${where}`;
        if (this.countWanted) {
          const n = (await db.query<{ n: number }>(`select count(*)::int n from ${T} t${where}`, this.params)).rows[0].n;
          if (this.head) return ok(null, n);
          return this.shape((await db.query(this.tail(sql), this.params)).rows, n);
        }
        return this.shape((await db.query(this.tail(sql), this.params)).rows);
      }
      if (this.op === "delete") {
        sql = `delete from ${T} t${where} returning t.*`;
      } else if (this.op === "update") {
        const patch = this.payload as Record<string, unknown>;
        const cols = Object.keys(patch);
        if (!cols.length) return ok([]);
        const list = cols.map(q).join(",");
        sql = `update ${T} t set (${list}) = (select ${list} from jsonb_populate_record(null::${T}, ${this.p(patch)}::jsonb))${where} returning t.*`;
      } else {
        const rows = (Array.isArray(this.payload) ? this.payload : [this.payload]) as Record<string, unknown>[];
        const out: unknown[] = [];
        for (const row of rows) {
          const cols = Object.keys(row);
          const list = cols.map(q).join(",");
          const params: unknown[] = [JSON.stringify(row)];
          let conflict = "";
          if (this.op === "upsert") {
            const target = this.conflict ? this.conflict.split(",").map((s) => q(s.trim())) : await this.primaryKey(db);
            const sets = cols.filter((c) => !target.includes(q(c)));
            conflict = this.ignoreDup || !sets.length
              ? ` on conflict (${target.join(",")}) do nothing`
              : ` on conflict (${target.join(",")}) do update set (${sets.map(q).join(",")}) = row(${sets.map((c) => "excluded." + q(c)).join(",")})`;
          }
          const ins = cols.length
            ? `insert into ${T} as t (${list}) select ${list} from jsonb_populate_record(null::${T}, $1::jsonb)${conflict} returning t.*`
            : `insert into ${T} as t default values returning t.*`;
          out.push(...(await db.query(ins, params)).rows);
        }
        this.client.changed(this.table);
        return this.returning ? this.shape(out) : ok(null);
      }
      const res = (await db.query(sql, this.params)).rows;
      this.client.changed(this.table);
      return this.returning ? this.shape(res) : ok(null);
    } catch (e) {
      return fail((e as Error).message, (e as { code?: string }).code);
    }
  }

  private tail(sql: string) {
    return sql + (this.orders.length ? " order by " + this.orders.join(",") : "") + (this.lim != null ? ` limit ${this.lim}` : "") + (this.off != null ? ` offset ${this.off}` : "");
  }
  private shape(rows: unknown[], count: number | null = null): Result {
    if (this.mode === "many") return ok(rows, count);
    if (rows.length === 1) return ok(rows[0], count);
    if (this.mode === "maybe" && rows.length === 0) return ok(null, count);
    return { ...fail(`JSON object requested, multiple (or no) rows returned (${rows.length})`, "PGRST116"), status: 406, statusText: "Not Acceptable" };
  }
  /** One level of embedded relations: a to-one link through <name>_id on this table,
   *  or a to-many link through <this>_id on the embedded table. */
  private async embedSql(db: PGlite): Promise<string> {
    let out = "";
    for (const { alias, table } of this.embeds) {
      const fk = singular(table) + "_id", back = singular(this.table.replace(/^ws_/, "")) + "_id";
      if ((await this.client.columns(db, this.table)).includes(fk))
        out += `, (select to_jsonb(e) from public.${q(table)} e where e.id = t.${q(fk)}) as ${q(alias)}`;
      else if ((await this.client.columns(db, table)).includes(back))
        out += `, coalesce((select jsonb_agg(to_jsonb(e)) from public.${q(table)} e where e.${q(back)} = t.id), '[]'::jsonb) as ${q(alias)}`;
    }
    return out;
  }
  private async primaryKey(db: PGlite): Promise<string[]> {
    const r = await db.query<{ c: string }>(`select a.attname c from pg_index i join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any(i.indkey)
      where i.indrelid = ('public.' || $1)::regclass and i.indisprimary`, [this.table]);
    return r.rows.map((x) => q(x.c));
  }
}

/** The preview user's session, made on first use so nothing runs when this module is unused. */
let made: ReturnType<typeof makeSession> | null = null;
function makeSession() {
  return {
    access_token: "preview", refresh_token: "preview", token_type: "bearer", expires_in: 3600 * 24 * 365,
    expires_at: Math.floor(Date.now() / 1000) + 3600 * 24 * 365,
    user: { id: PREVIEW_USER_ID, email: "preview@workspace.local", aud: "authenticated", role: "authenticated", app_metadata: {}, user_metadata: {}, created_at: new Date(0).toISOString() },
  };
}
const session = () => (made ??= makeSession());

class PreviewClient {
  private cols = new Map<string, string[]>();
  private getDb: GetDb;
  constructor(getDb: GetDb) { this.getDb = getDb; }
  from(table: string) { return new Query(this.getDb, this, table); }
  /** Writes in preview mode stay in memory until the page reloads. */
  changed(_table: string) { /* views reload through the app's own change events */ }
  async columns(db: PGlite, table: string) {
    if (!this.cols.has(table)) {
      const r = await db.query<{ c: string }>(`select column_name c from information_schema.columns where table_schema = 'public' and table_name = $1`, [table]);
      this.cols.set(table, r.rows.map((x) => x.c));
    }
    return this.cols.get(table)!;
  }
  async rpc(name: string, args: Record<string, unknown> = {}): Promise<Result> {
    try {
      const db = await this.getDb();
      const names = Object.keys(args);
      const params = names.map((k) => { const v = args[k]; return v !== null && typeof v === "object" && !Array.isArray(v) ? JSON.stringify(v) : v; });
      const call = `public.${q(name)}(${names.map((k, i) => `${q(k)} => $${i + 1}`).join(",")})`;
      const info = await db.query<{ set: boolean; type: string }>(`select proretset set, prorettype::regtype::text type from pg_proc where proname = $1 and pronamespace = 'public'::regnamespace limit 1`, [name]);
      const fn = info.rows[0];
      if (!fn) return fail(`Function ${name} does not exist in preview mode.`);
      if (fn.set || fn.type === "record") return ok((await db.query(`select * from ${call}`, params)).rows);
      const r = await db.query<{ r: unknown }>(`select ${call} as r`, params);
      return ok(fn.type === "void" ? null : r.rows[0]?.r ?? null);
    } catch (e) {
      return fail((e as Error).message, (e as { code?: string }).code);
    }
  }
  auth = {
    getSession: async () => ({ data: { session: session() }, error: null }),
    getUser: async () => ({ data: { user: session().user }, error: null }),
    onAuthStateChange: (cb: (event: string, s: ReturnType<typeof makeSession> | null) => void) => {
      setTimeout(() => cb("INITIAL_SESSION", session()), 0);
      return { data: { subscription: { unsubscribe() {} } } };
    },
    signInWithPassword: async () => ({ data: { session: session(), user: session().user }, error: null }),
    signOut: async () => ({ error: null }),
  };
  storage = {
    from: (bucket: string) => ({
      upload: async (path: string) => ({ data: { path, fullPath: `${bucket}/${path}` }, error: null }),
      download: async () => ({ data: new Blob([]), error: null }),
      list: async () => ({ data: [], error: null }),
      remove: async (paths: string[]) => ({ data: paths.map((name) => ({ name })), error: null }),
      createSignedUrl: async () => ({ data: { signedUrl: "data:," }, error: null }),
      createSignedUrls: async (paths: string[]) => ({ data: paths.map((path) => ({ path, signedUrl: "data:,", error: null })), error: null }),
      getPublicUrl: () => ({ data: { publicUrl: "data:," } }),
    }),
  };
  functions = {
    invoke: async (name: string) => ({ data: null, error: { message: `${name} is not available in preview mode.` } }),
  };
  channel() { const ch = { on: () => ch, subscribe: () => ch, unsubscribe: async () => "ok" }; return ch; }
  removeChannel() { return Promise.resolve("ok"); }
}

export const createPreviewClient = (getDb: GetDb) => new PreviewClient(getDb);
export type { PreviewClient };
