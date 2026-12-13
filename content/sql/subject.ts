import type { Subject } from "@tintelix/schema";

const l = (slug: string, topic: string, title: string, summary: string, buildsOn: string[] = []) => ({
  id: `sql-${slug}`, slug, topic, title, summary, buildsOn: buildsOn.map((b) => `sql-${b}`),
});

/** The 51 SQL lessons in ten modules (HLD's SQL expansion); the unbuilt ones show as coming soon. Every query runs in a real Postgres in the browser. */
export const sql: Subject = {
  id: "sql",
  title: "SQL",
  blurb: "Real queries against a real Postgres, running in your browser.",
  phase: 3,
  modules: [
    {
      title: "Reading rows",
      lessons: [
        l("app-and-database", "How an app talks to a database", "Ask, and the database answers", "The shop app sends a query; tables of rows and columns send back the answer, and keys link them."),
        l("select", "SELECT", "Pick the columns you need", "The table appears whole, then only the columns you name stay lit.", ["app-and-database"]),
        l("where", "WHERE", "Only the rows that match", "Each row is tested and the losers fade; a comparison with NULL is never true.", ["select"]),
        l("null", "NULL", "The value that isn't there", "A missing city is unknown, not empty, so = NULL matches nothing; IS NULL and COALESCE handle it.", ["where"]),
        l("order-by", "ORDER BY", "Who comes first?", "Rows slide into order; ties stay in any order until you add a second key.", ["select"]),
        l("distinct", "DISTINCT", "Every city, once", "Duplicate rows fold into one.", ["select"]),
        l("limit-offset", "LIMIT, OFFSET and keyset paging", "The top five, then the next", "Sorted rows are cut to a page; keyset paging starts after the last row seen, so deep pages stay cheap.", ["order-by"]),
      ],
    },
    {
      title: "Summarising",
      lessons: [
        l("aggregates", "COUNT, SUM, AVG", "How many, how much?", "Rows fold into one number; COUNT(*) counts rows while COUNT(column) skips NULLs.", ["select"]),
        l("group-by", "GROUP BY", "Who spends the most?", "Rows drop into buckets, then each bucket folds into one row.", ["aggregates"]),
        l("having", "HAVING", "Only the big spenders", "Whole groups are tested after they're summed.", ["where", "group-by"]),
        l("case-when", "CASE WHEN", "Label every order", "Each row takes its label from the first rule it matches.", ["select"]),
        l("dates", "Working with dates", "Sales by month", "date_trunc and intervals group orders by month; a half-open range never misses the last day.", ["where", "group-by"]),
        l("query-order", "The order a query runs in", "Why WHERE can't see your alias", "Clauses light up in the order they run: FROM first, SELECT late, ORDER BY last.", ["having"]),
      ],
    },
    {
      title: "Combining tables",
      lessons: [
        l("inner-join", "INNER JOIN", "Whose order is this?", "Each order finds its customer; rows without a match vanish.", ["select"]),
        l("left-join", "LEFT JOIN", "Who never ordered?", "Every customer stays; a missing match is filled with NULL.", ["inner-join"]),
        l("left-join-where", "The WHERE that undoes a LEFT JOIN", "Where did my NULL rows go?", "A filter on the right table in WHERE drops the kept rows; moved into ON, they stay.", ["where", "left-join"]),
        l("other-joins", "RIGHT, FULL, CROSS and self joins", "Every other way to join", "RIGHT flips LEFT, FULL keeps both sides, CROSS pairs everything, and staff joins to itself.", ["left-join"]),
        l("row-explosion", "Joins that multiply rows", "Why is revenue three times too big?", "Joining orders to their items repeats each total; sum first, then join.", ["group-by", "inner-join"]),
      ],
    },
    {
      title: "Subqueries and sets",
      lessons: [
        l("subqueries", "Subqueries", "A query inside a query", "One value, a list for IN, or a whole table in FROM, each from its own SELECT.", ["aggregates", "inner-join"]),
        l("correlated-exists", "Correlated subqueries and EXISTS", "Does this customer have any orders?", "The inner query reruns for each row; EXISTS stops at the first match; NOT IN trips on NULL.", ["null", "subqueries"]),
        l("cte", "WITH (CTE)", "Name a step, use it later", "A named step's result appears first, then the main query reads from it.", ["group-by", "subqueries"]),
        l("recursive-cte", "Recursive CTEs", "Walk the whole org chart", "Start from the founder and add the next level of staff each round, until nobody is left.", ["other-joins", "cte"]),
        l("set-operations", "UNION, INTERSECT and EXCEPT", "Stack two results together", "UNION removes repeats and UNION ALL keeps them; INTERSECT keeps the overlap, EXCEPT the difference.", ["select"]),
      ],
    },
    {
      title: "Window functions",
      lessons: [
        l("window-basics", "OVER and PARTITION BY", "Totals without losing the rows", "Unlike GROUP BY, every row stays and gets its group's total beside it.", ["group-by"]),
        l("row-number", "ROW_NUMBER() OVER", "Each customer's latest order", "Rows split by customer, sort by date and get numbered; keep number 1.", ["order-by", "window-basics"]),
        l("rank", "RANK and DENSE_RANK", "Who's tied for first?", "Ties share a rank: RANK skips the next number, DENSE_RANK doesn't.", ["row-number"]),
        l("running-totals", "Running totals and moving averages", "Revenue so far, day by day", "SUM over an ordered window adds up as it goes; a frame of 3 rows gives a moving average.", ["dates", "window-basics"]),
        l("lag-lead", "LAG and LEAD", "How long since the last order?", "Each row can see the row before or after it, so the gap between orders is one subtraction.", ["window-basics"]),
      ],
    },
    {
      title: "Changing data",
      lessons: [
        l("insert", "INSERT INTO", "Add a new product", "A new row slides in; a duplicate key is turned away.", ["select"]),
        l("update", "UPDATE", "Change some rows, not all", "Matching rows change; forget WHERE and every row does.", ["where"]),
        l("delete", "DELETE", "Remove only what you mean", "Matching rows fade out, and WHERE decides which.", ["where"]),
        l("upsert", "Upserts: ON CONFLICT", "Insert it, or update it if it's there", "A duplicate key fails; DO NOTHING skips it and DO UPDATE changes the row that's there.", ["insert"]),
        l("transactions", "Transactions", "All of it, or none of it", "An order, its items and the new stock are written together; a failure halfway undoes all three.", ["insert", "update"]),
      ],
    },
    {
      title: "Defining tables",
      lessons: [
        l("create-table", "CREATE TABLE", "Make a new table", "An empty table appears with your columns and their rules."),
        l("constraints", "Constraints", "Rules the table enforces", "NOT NULL, UNIQUE, CHECK and DEFAULT turn bad rows away before they're saved.", ["create-table"]),
        l("foreign-keys", "Foreign keys and cascades", "No order without a customer", "An order can't point at a missing customer; deleting one is blocked, cascades or sets NULL.", ["constraints"]),
        l("alter-table", "ALTER TABLE", "Add a column later", "A column joins a table that already has rows.", ["create-table"]),
        l("drop-table", "DROP TABLE", "Gone, and what goes with it", "The table disappears; CASCADE takes the views that depend on it.", ["create-table"]),
        l("truncate", "TRUNCATE", "Empty it in one go", "Every row goes at once, but the table stays.", ["delete"]),
      ],
    },
    {
      title: "Indexes and performance",
      lessons: [
        l("create-index", "CREATE INDEX", "Find it without reading all", "A sorted lookup beside the table lets WHERE skip the full scan.", ["where"]),
        l("query-plan", "Reading a query plan", "What Postgres actually did", "EXPLAIN draws the plan as a tree, read from the bottom up; ANALYZE adds what really happened.", ["create-index"]),
        l("composite-index", "Composite indexes", "Column order matters", "An index on (customer, day) serves customer alone and both together, but not day alone.", ["query-plan"]),
        l("index-cost", "What an index costs", "Faster reads, slower writes", "Every insert updates every index, and a column wrapped in a function skips its index.", ["insert", "composite-index"]),
      ],
    },
    {
      title: "Databases in real apps",
      lessons: [
        l("sql-injection", "SQL injection and parameters", "Never glue input into SQL", "A login glued from text returns every customer; a $1 parameter keeps input as plain text.", ["where"]),
        l("n-plus-one", "The N+1 query problem", "One query, not fifty", "A page that asks once per order sends 1 + N queries; one join sends 1.", ["inner-join", "subqueries"]),
        l("two-users", "Two users at once", "Two shoppers, one last lamp", "Both read the stock and both write it back, losing a sale; stock = stock - 1 and FOR UPDATE stop it.", ["transactions"]),
        l("live-schema", "Changing a live schema", "Change the table while it's busy", "Add a column nullable, fill it in batches, then require it; build indexes concurrently.", ["alter-table", "create-index"]),
      ],
    },
    {
      title: "Designing tables",
      lessons: [
        l("normalization", "Normalization", "One fact, one place", "A city copied onto every order goes stale when the customer moves; store it once.", ["create-table"]),
        l("many-to-many", "One-to-many and many-to-many", "Orders, products and the table between", "Each order has one customer; orders and products meet through order_items.", ["foreign-keys", "normalization"]),
        l("choosing-keys", "Choosing keys", "Which column makes a row unique?", "Natural keys that change against surrogate ids; serial against UUID; two-column keys.", ["normalization"]),
        l("views", "Views and materialized views", "Save a query, or save its answer", "A view saves a query; a materialized view saves its result until REFRESH.", ["cte", "normalization"]),
      ],
    },
  ],
};
