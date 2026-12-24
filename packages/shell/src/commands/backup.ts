import { shopData } from "@tintelix/sql/shop";
import { pathNote } from "../args";
import { sayError } from "./basic";
import type { Command } from "./types";

const SOCKET = 'pg_dump: error: connection to server on socket "/var/run/postgresql/.s.PGSQL.5432" failed: FATAL:  ';
/** The roles the shop's PostgreSQL knows, each logging in as the Unix user of the same name. */
const ROLES = new Set(["postgres", "root", "dev"]);

type Value = string | number | null | undefined;
const copyValue = (v: Value) => (v === null || v === undefined || v === "" ? "\\N" : String(v).replace(/\\/g, "\\\\").replace(/\t/g, "\\t"));

/** A table in pg_dump's plain format: its CREATE TABLE, and later its COPY block. */
function table(name: string, columns: [string, string, boolean][], rows: Value[][]) {
  const create = [
    "--",
    `-- Name: ${name}; Type: TABLE; Schema: public; Owner: shop`,
    "--",
    "",
    `CREATE TABLE public.${name} (`,
    columns.map(([c, type, notNull], i) => `    ${c} ${type}${notNull ? " NOT NULL" : ""}${i < columns.length - 1 ? "," : ""}`).join("\n"),
    ");",
    "",
    "",
    `ALTER TABLE public.${name} OWNER TO shop;`,
    "",
  ];
  const copy = ["--", `-- Data for Name: ${name}; Type: TABLE DATA; Schema: public; Owner: shop`, "--", "", `COPY public.${name} (${columns.map(([c]) => c).join(", ")}) FROM stdin;`, ...rows.map((r) => r.map(copyValue).join("\t")), "\\.", "", ""];
  const key = ["--", `-- Name: ${name} ${name}_pkey; Type: CONSTRAINT; Schema: public; Owner: shop`, "--", "", `ALTER TABLE ONLY public.${name}`, `    ADD CONSTRAINT ${name}_pkey PRIMARY KEY (id);`, "", ""];
  return { create, copy, key };
}

/** The shop database as `pg_dump shop` prints it. */
export function shopDump(): string {
  const data = shopData();
  const tables = [
    table("customers", [["id", "integer", true], ["name", "text", true], ["email", "text", true], ["city", "text", false], ["country", "text", true], ["signed_up", "date", true]], data.customers.map((c) => [c.id, c.name, c.email, c.city, c.country, c.signed_up])),
    table("orders", [["id", "integer", true], ["customer_id", "integer", true], ["ordered_at", "date", true], ["status", "text", true], ["total", "integer", true], ["coupon", "text", false]], data.orders.map((o) => [o.id, o.customer_id, o.ordered_at, o.status, o.total, o.coupon])),
    table("products", [["id", "integer", true], ["name", "text", true], ["category", "text", true], ["price", "integer", true], ["stock", "integer", true]], data.products.map((p) => [p.id, p.name, p.category, p.price, p.stock])),
  ];
  const head = [
    "--",
    "-- PostgreSQL database dump",
    "--",
    "",
    "-- Dumped from database version 16.4 (Ubuntu 16.4-0ubuntu0.24.04.2)",
    "-- Dumped by pg_dump version 16.4 (Ubuntu 16.4-0ubuntu0.24.04.2)",
    "",
    "SET statement_timeout = 0;",
    "SET lock_timeout = 0;",
    "SET idle_in_transaction_session_timeout = 0;",
    "SET client_encoding = 'UTF8';",
    "SET standard_conforming_strings = on;",
    "SELECT pg_catalog.set_config('search_path', '', false);",
    "SET check_function_bodies = false;",
    "SET xmloption = content;",
    "SET client_min_messages = warning;",
    "SET row_security = off;",
    "",
    "SET default_tablespace = '';",
    "",
    "SET default_table_access_method = heap;",
    "",
  ];
  const foot = ["--", "-- PostgreSQL database dump complete", "--", "", ""];
  return [...head, ...tables.flatMap((t) => t.create), ...tables.flatMap((t) => t.copy), ...tables.flatMap((t) => t.key), ...foot].join("\n");
}

const pgDump: Command = {
  name: "pg_dump",
  summary: "writes a PostgreSQL database out as SQL that rebuilds it",
  spec: { operand: { label: "database", note: () => "the database to dump" } },
  run(ctx, _flags, operands) {
    const user = ctx.shell.user;
    if (!ROLES.has(user)) {
      ctx.err(`${SOCKET}role "${user}" does not exist\n`);
      return 1;
    }
    const db = operands[0] ?? user;
    if (db !== "shop") {
      ctx.err(`${SOCKET}database "${db}" does not exist\n`);
      return 1;
    }
    ctx.out(shopDump());
    return 0;
  },
};

/** A stand-in for DEFLATE: the same text always gives the same gzip-shaped bytes, about 27% of its size. */
export function fakeGzip(text: string): string {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619) >>> 0;
  const n = Math.ceil(new TextEncoder().encode(text).length * 0.27);
  let body = "";
  for (let i = 0; i < n; i++) {
    h = (Math.imul(h, 1664525) + 1013904223) >>> 0;
    body += String.fromCharCode(33 + (h % 94));
  }
  return `\u001f\u008b\u0008\u0000\u0000\u0000\u0000\u0000\u0000\u0003${body}`;
}

const gzip: Command = {
  name: "gzip",
  summary: "compresses a file to file.gz, or its input to its output",
  spec: { flags: { f: "force: write to a terminal, overwrite", c: "write to standard output, keep the file" }, long: { force: "f", stdout: "c" }, operand: { label: "file", note: pathNote } },
  run(ctx, flags, operands) {
    const sh = ctx.shell;
    if (!operands.length || flags.has("c")) {
      if (ctx.tty && !flags.has("f")) {
        ctx.err("gzip: compressed data not written to a terminal. Use -f to force compression.\nFor help, type: gzip -h\n");
        return 1;
      }
      if (!operands.length) {
        ctx.out(fakeGzip(ctx.stdin ?? ""));
        return 0;
      }
    }
    let status = 0;
    for (const name of operands) {
      const abs = sh.resolve(name);
      const read = sh.fs.read(abs, sh.who());
      if (!read.ok) {
        sayError(ctx, `gzip: ${name}: `, read.error);
        status = 1;
        continue;
      }
      if (flags.has("c")) {
        ctx.out(fakeGzip(read.content));
        continue;
      }
      const w = sh.fs.write(`${abs}.gz`, fakeGzip(read.content), sh.who(), sh.now, { umask: sh.umask() });
      if (!w.ok) {
        sayError(ctx, `gzip: ${name}.gz: `, w.error);
        status = 1;
        continue;
      }
      sh.fs.remove(abs, sh.who(), sh.now, { dir: false });
    }
    return status;
  },
};

const runParts: Command = {
  name: "run-parts",
  summary: "runs every program in a folder, in name order",
  spec: { flags: { R: "say which program printed what", v: "say each program before running it" }, long: { report: "R", verbose: "v" }, operand: { label: "folder", note: pathNote } },
  run(ctx, _flags, operands) {
    const sh = ctx.shell;
    const dir = operands[0];
    if (dir === undefined) {
      ctx.err("run-parts: missing operand\n");
      return 1;
    }
    const listed = sh.fs.list(sh.resolve(dir), sh.who());
    if (!listed.ok) {
      ctx.err(`run-parts: failed to open directory ${dir}: No such file or directory\n`);
      return 1;
    }
    let status = 0;
    for (const [name, node] of listed.entries) {
      // run-parts skips names with dots (.placeholder, *.dpkg-old) and anything it may not run.
      if (!/^[A-Za-z0-9_-]+$/.test(name) || node.kind !== "file" || !sh.fs.can(node, sh.who(), "exec")) continue;
      const result = sh.runProgram([`${dir.replace(/\/$/, "")}/${name}`], ctx);
      if (result) status = 1;
    }
    return status;
  },
};

export const BACKUP: Command[] = [pgDump, gzip, runParts];
