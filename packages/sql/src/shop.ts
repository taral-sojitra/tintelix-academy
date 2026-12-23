/**
 * The made-up Tintelix Shop's rows, generated once from a fixed seed, so they never change. The SQL seed turns them
 * into tables; the APIs subject's mock shop serves them as JSON. Pure data: no Postgres here.
 */

export interface CustomerRow { id: number; name: string; email: string; city: string | null; country: string; signed_up: string }
export interface ProductRow { id: number; name: string; category: string; price: number; stock: number }
export interface OrderRow { id: number; customer_id: number; ordered_at: string; status: string; total: number; coupon: string | null }
export interface OrderItemRow { order_id: number; product_id: number; quantity: number; unit_price: number }
export interface StaffRow { id: number; name: string; role: string; manager_id: number | null }
export interface ShopData { customers: CustomerRow[]; products: ProductRow[]; orders: OrderRow[]; orderItems: OrderItemRow[]; staff: StaffRow[] }

const CUSTOMERS: [string, string | null, string, string][] = [
  // name, city, country, signed_up
  ["Aarav Shah", "Ahmedabad", "India", "2025-01-14"],
  ["Diya Patel", "Surat", "India", "2025-02-03"],
  ["Kabir Mehta", "Mumbai", "India", "2025-02-21"],
  ["Ananya Iyer", "Chennai", "India", "2025-03-09"],
  ["Vihaan Rao", "Bengaluru", "India", "2025-03-30"],
  ["Ishita Nair", "Kochi", "India", "2025-04-12"],
  ["Arjun Desai", "Pune", "India", "2025-05-02"],
  ["Meera Joshi", null, "India", "2025-05-19"],
  ["Rohan Gupta", "Delhi", "India", "2025-06-07"],
  ["Saanvi Reddy", "Bengaluru", "India", "2025-06-25"],
  ["Aditya Kulkarni", "Pune", "India", "2025-07-16"],
  ["Tara Fernandes", null, "India", "2025-08-04"],
  ["Nikhil Verma", "Delhi", "India", "2025-08-28"],
  ["Priya Menon", "Dubai", "UAE", "2025-09-15"],
  ["Yash Trivedi", "Ahmedabad", "India", "2025-10-03"],
  ["Zara Khan", "Singapore", "Singapore", "2025-11-11"],
  ["Dev Malhotra", null, "India", "2025-12-01"],
  ["Riya Sen", "Mumbai", "India", "2026-02-17"],
  ["Om Chauhan", "Surat", "India", "2026-06-08"],
  ["Leela Bose", null, "UK", "2026-09-22"],
];

/** Customers who never order: gives LEFT JOIN and NOT EXISTS something to find. */
const NEVER_ORDER = new Set([12, 17, 19, 20]);

const PRODUCTS: [string, string, number, number][] = [
  // name, category, price, stock
  ["Wireless Earbuds", "Electronics", 2499, 120],
  ["Smart Watch", "Electronics", 5999, 45],
  ["Power Bank", "Electronics", 1299, 200],
  ["Bluetooth Speaker", "Electronics", 3499, 60],
  ["USB-C Cable", "Electronics", 499, 500],
  ["Steel Water Bottle", "Home", 699, 300],
  ["Cotton Bedsheet", "Home", 1499, 80],
  ["Table Lamp", "Home", 1299, 40],
  ["Spice Box", "Home", 899, 0],
  ["The Pragmatic Coder", "Books", 599, 70],
  ["Data at Scale", "Books", 899, 35],
  ["Notebook Pack", "Books", 249, 400],
  ["Yoga Mat", "Fitness", 1199, 90],
  ["Dumbbell Pair", "Fitness", 2299, 25],
  ["Skipping Rope", "Fitness", 499, 150],
];

/** The people who run the shop, for self joins and recursive CTEs: name, role, manager's id (row order is id order). */
const STAFF: [string, string, number | null][] = [
  ["Neha Kapoor", "Founder", null],
  ["Raj Iyer", "Head of Operations", 1],
  ["Sana Qureshi", "Head of Engineering", 1],
  ["Kunal Shah", "Warehouse Lead", 2],
  ["Anita Das", "Support Lead", 2],
  ["Farhan Ali", "Engineer", 3],
  ["Lily Thomas", "Engineer", 3],
  ["Manoj Pillai", "Packer", 4],
];

const STATUSES = ["delivered", "delivered", "delivered", "delivered", "shipped", "shipped", "placed", "cancelled"];
const COUPONS = ["WELCOME10", "DIWALI15", "FREESHIP"];

function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const iso = (d: Date) => d.toISOString().slice(0, 10);
const email = (name: string) => name.toLowerCase().replace(/[^a-z]+/g, ".") + "@example.com";

/** Every row of the shop, freshly built: callers may change what they get without touching anyone else's copy. */
export function shopData(): ShopData {
  const rand = mulberry32(2026);
  const pick = <T,>(xs: T[]): T => xs[Math.floor(rand() * xs.length)]!;
  const customers: CustomerRow[] = CUSTOMERS.map(([name, city, country, signed], i) => ({ id: i + 1, name, email: email(name), city, country, signed_up: signed }));
  const products: ProductRow[] = PRODUCTS.map(([name, category, price, stock], i) => ({ id: i + 1, name, category, price, stock }));

  // 60 orders between 5 Jan and 31 Oct 2026, ids in date order, 150 lines in all.
  const buyers = CUSTOMERS.map((_, i) => i + 1).filter((id) => !NEVER_ORDER.has(id));
  const start = Date.UTC(2026, 0, 5);
  const span = Date.UTC(2026, 9, 31) - start;
  const dates = Array.from({ length: 60 }, () => new Date(start + Math.floor(rand() * span / 86400000) * 86400000)).sort((a, b) => +a - +b);
  const counts = dates.map(() => 1 + Math.floor(rand() * 4));
  let total = counts.reduce((a, b) => a + b, 0);
  while (total !== 150) {
    const i = Math.floor(rand() * counts.length);
    const c = counts[i]!;
    if (total < 150 && c < 4) { counts[i] = c + 1; total++; }
    else if (total > 150 && c > 1) { counts[i] = c - 1; total--; }
  }

  const orders: OrderRow[] = [];
  const orderItems: OrderItemRow[] = [];
  dates.forEach((date, i) => {
    const orderId = i + 1;
    const eligible = buyers.filter((id) => CUSTOMERS[id - 1]![3] <= iso(date));
    const customer = pick(eligible);
    const chosen = new Set<number>();
    while (chosen.size < counts[i]!) chosen.add(1 + Math.floor(rand() * PRODUCTS.length));
    let sum = 0;
    for (const pid of [...chosen].sort((a, b) => a - b)) {
      const qty = rand() < 0.7 ? 1 : 2 + Math.floor(rand() * 2);
      const price = PRODUCTS[pid - 1]![2];
      sum += qty * price;
      orderItems.push({ order_id: orderId, product_id: pid, quantity: qty, unit_price: price });
    }
    // The coupon is drawn before the status: the order of draws is what keeps the data the same.
    const coupon = rand() < 0.15 ? pick(COUPONS) : null;
    orders.push({ id: orderId, customer_id: customer, ordered_at: iso(date), status: pick(STATUSES), total: sum, coupon });
  });

  // Fixed rows, with no draws from rand(), so the order data stays exactly as it was.
  const staff: StaffRow[] = STAFF.map(([name, role, manager], i) => ({ id: i + 1, name, role, manager_id: manager }));
  return { customers, products, orders, orderItems, staff };
}
