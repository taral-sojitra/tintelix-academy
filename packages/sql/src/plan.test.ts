import { describe, expect, it } from "vitest";
import { planTree } from "./plan";

describe("planTree", () => {
  it("labels each node as EXPLAIN does, keeps its condition, and the estimated and actual rows", () => {
    const tree = planTree({
      "Node Type": "Hash Join", "Join Type": "Inner", "Plan Rows": 680, "Hash Cond": "(o.customer_id = c.id)", "Actual Rows": 60, "Actual Loops": 1,
      Plans: [
        { "Node Type": "Seq Scan", "Relation Name": "orders", Alias: "o", "Plan Rows": 680, "Actual Rows": 60, "Actual Loops": 1 },
        { "Node Type": "Hash", "Plan Rows": 490, "Actual Rows": 17, "Actual Loops": 1, Plans: [
          { "Node Type": "Seq Scan", "Relation Name": "customers", Alias: "c", "Plan Rows": 490, Filter: "(country = 'India'::text)", "Rows Removed by Filter": 3, "Actual Rows": 17, "Actual Loops": 1 },
        ] },
      ],
    });
    expect(tree).toEqual({
      type: "Hash Join", label: "Hash Join", detail: "Hash Cond: (o.customer_id = c.id)", est: 680, actual: 60, loops: 1,
      children: [
        { type: "Seq Scan", label: "Seq Scan on orders o", est: 680, actual: 60, loops: 1, children: [] },
        { type: "Hash", label: "Hash", est: 490, actual: 17, loops: 1, children: [
          { type: "Seq Scan", label: "Seq Scan on customers c", detail: "Filter: (country = 'India'::text)", est: 490, actual: 17, loops: 1, removed: 3, children: [] },
        ] },
      ],
    });
  });

  it("names indexes, a backward scan, a write and an aggregate's strategy the way EXPLAIN prints them", () => {
    const leaf = (n: Record<string, unknown>) => planTree({ "Plan Rows": 1, ...n }).label;
    expect(leaf({ "Node Type": "Index Scan", "Index Name": "pv_at", "Relation Name": "page_views", Alias: "page_views", "Scan Direction": "Backward" })).toBe("Index Scan Backward using pv_at on page_views");
    expect(leaf({ "Node Type": "Bitmap Index Scan", "Index Name": "pv_customer" })).toBe("Bitmap Index Scan on pv_customer");
    expect(leaf({ "Node Type": "ModifyTable", Operation: "Delete", "Relation Name": "order_items", Alias: "order_items" })).toBe("Delete on order_items");
    expect(leaf({ "Node Type": "Aggregate", Strategy: "Hashed" })).toBe("HashAggregate");
    expect(planTree({ "Node Type": "Sort", "Plan Rows": 20000, "Sort Key": ["viewed_at DESC"] }).detail).toBe("Sort Key: viewed_at DESC");
  });

  it("prints a join's type, the name a CTE, function or subquery scan reads, and every condition", () => {
    const leaf = (n: Record<string, unknown>) => planTree({ "Plan Rows": 1, ...n });
    expect(leaf({ "Node Type": "Hash Join", "Join Type": "Left" }).label).toBe("Hash Left Join");
    expect(leaf({ "Node Type": "Hash Join", "Join Type": "Anti" }).label).toBe("Hash Anti Join");
    expect(leaf({ "Node Type": "Nested Loop", "Join Type": "Semi" }).label).toBe("Nested Loop Semi Join");
    expect(leaf({ "Node Type": "Merge Join", "Join Type": "Right" }).label).toBe("Merge Right Join");
    expect(leaf({ "Node Type": "CTE Scan", "CTE Name": "daily", Alias: "d" }).label).toBe("CTE Scan on daily d");
    expect(leaf({ "Node Type": "Function Scan", "Function Name": "generate_series", Alias: "g" }).label).toBe("Function Scan on generate_series g");
    expect(leaf({ "Node Type": "Subquery Scan", Alias: "customer_totals" }).label).toBe("Subquery Scan on customer_totals");
    expect(leaf({ "Node Type": "Index Scan", "Index Name": "pv_at", "Relation Name": "page_views", Alias: "page_views", "Index Cond": "(viewed_at > now())", Filter: "(customer_id = 3)" }).detail)
      .toBe("Index Cond: (viewed_at > now()) · Filter: (customer_id = 3)");
  });

  it("leaves actual rows out when the plan wasn't run", () => {
    expect(planTree({ "Node Type": "Seq Scan", "Relation Name": "products", Alias: "products", "Plan Rows": 233 })).toEqual({ type: "Seq Scan", label: "Seq Scan on products", est: 233, children: [] });
  });
});
