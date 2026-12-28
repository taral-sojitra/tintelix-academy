import type { Question } from "@tintelix/schema";

export const manyToManyQuestions: Question[] = [
  {
    id: "m2m-link-side",
    lesson: "sql-many-to-many",
    step: "one-to-many",
    level: 1,
    type: "choice",
    prompt: "One customer has many orders, and each order has one customer. Where does the link go?",
    options: ["A customer_id on each order", "A list of order ids on each customer", "A table between the two"],
    answer: 0,
    why: "In a one-to-many, the link goes on the many side: every order points at its customer, and the customer holds no list. A table between is for many-to-many; here one column on each order is enough.",
  },
  {
    id: "m2m-comma",
    lesson: "sql-many-to-many",
    step: "comma-list",
    level: 2,
    type: "choice",
    prompt: "order_lists keeps each order's products as text, like '6,10,13,14'. Why does WHERE product_ids LIKE '%1%' find too many orders for product 1?",
    options: ["It also matches 10 to 15", "LIKE ignores the commas", "It matches the order id too"],
    answer: 0,
    why: "It's a text search: any 1 matches, so 10, 11, 12 and up count as product 1. A table between, with one id per row, has no such problem.",
  },
  {
    id: "m2m-pair-facts",
    lesson: "sql-many-to-many",
    step: "facts-about-the-pair",
    level: 2,
    type: "choice",
    prompt: "Order 1 took 2 water bottles at ₹699 each. Where do quantity and unit_price live?",
    options: ["On order_items, beside the two ids", "On orders, as the order's facts", "On products, as the product's facts"],
    answer: 0,
    why: "They're facts about this order and this product together, so they sit on the table between, with the pair.",
  },
];
