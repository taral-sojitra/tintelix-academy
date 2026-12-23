import { PGlite } from "@electric-sql/pglite";
import { pgliteDb, type Db } from "./db";
import { shopData } from "./shop";

export { SHOP_TABLES, type ShopTable } from "./tables";

/** The made-up Tintelix Shop every SQL lesson queries, built from the shared rows in ./shop. */

const q = (s: string) => `'${s.replace(/'/g, "''")}'`;
const text = (s: string | null) => (s === null ? "NULL" : q(s));

function build(): string {
  const { customers, products, orders, orderItems, staff } = shopData();
  const out: string[] = [
    `CREATE TABLE customers (id serial PRIMARY KEY, name text NOT NULL, email text UNIQUE NOT NULL, city text, country text NOT NULL, signed_up date NOT NULL);`,
    `CREATE TABLE products (id serial PRIMARY KEY, name text NOT NULL, category text NOT NULL, price numeric(10,2) NOT NULL, stock integer NOT NULL);`,
    `CREATE TABLE orders (id serial PRIMARY KEY, customer_id integer NOT NULL REFERENCES customers(id), ordered_at date NOT NULL, status text NOT NULL, total numeric(10,2) NOT NULL, coupon text);`,
    `CREATE TABLE order_items (order_id integer NOT NULL REFERENCES orders(id), product_id integer NOT NULL REFERENCES products(id), quantity integer NOT NULL CHECK (quantity > 0), unit_price numeric(10,2) NOT NULL, PRIMARY KEY (order_id, product_id));`,
  ];
  out.push("INSERT INTO customers (name, email, city, country, signed_up) VALUES\n" + customers.map((c) => `(${q(c.name)}, ${q(c.email)}, ${text(c.city)}, ${q(c.country)}, ${q(c.signed_up)})`).join(",\n") + ";");
  out.push("INSERT INTO products (name, category, price, stock) VALUES\n" + products.map((p) => `(${q(p.name)}, ${q(p.category)}, ${p.price.toFixed(2)}, ${p.stock})`).join(",\n") + ";");
  out.push("INSERT INTO orders (customer_id, ordered_at, status, total, coupon) VALUES\n" + orders.map((o) => `(${o.customer_id}, ${q(o.ordered_at)}, ${q(o.status)}, ${o.total.toFixed(2)}, ${text(o.coupon)})`).join(",\n") + ";");
  out.push("INSERT INTO order_items (order_id, product_id, quantity, unit_price) VALUES\n" + orderItems.map((i) => `(${i.order_id}, ${i.product_id}, ${i.quantity}, ${i.unit_price.toFixed(2)})`).join(",\n") + ";");
  out.push(`CREATE TABLE staff (id serial PRIMARY KEY, name text NOT NULL, role text NOT NULL, manager_id integer REFERENCES staff(id));`);
  out.push("INSERT INTO staff (name, role, manager_id) VALUES\n" + staff.map((s) => `(${q(s.name)}, ${q(s.role)}, ${s.manager_id === null ? "NULL" : s.manager_id})`).join(",\n") + ";");
  return out.join("\n");
}

/**
 * ANALYZE writes each table's row count in place, outside any transaction, so it can't be rolled back. Analyzing once
 * here means the planner knows the real counts from the start. Not everything later is undone, though: CREATE INDEX
 * still writes a table's page counts in place, and the pages that a rolled-back insert added stay in the file, so a
 * page count (144 for page_views) can grow during one visit after a learner's own inserts.
 */
export const SHOP_SQL: string = `${build()}\nANALYZE;`;

/** A fresh shop in a new in-memory Postgres (Node and tests; the browser worker does the same itself). */
export async function openShop(): Promise<Db> {
  const pg = await PGlite.create();
  await pg.exec(SHOP_SQL);
  return pgliteDb(pg);
}
