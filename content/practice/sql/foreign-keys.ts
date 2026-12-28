import type { Question } from "@tintelix/schema";

export const foreignKeysQuestions: Question[] = [
  {
    id: "fk-missing",
    lesson: "sql-foreign-keys",
    step: "missing",
    level: 1,
    type: "choice",
    prompt: "orders.customer_id REFERENCES customers(id). An order is inserted for customer 999, who doesn't exist. What happens?",
    options: ["Refused: there's no customer 999", "It goes in, with customer_id NULL", "Customer 999 is made for it"],
    answer: 0,
    why: "Every customer_id must be a customer's id, so an order that would point at nobody is turned away.",
  },
  {
    id: "fk-history",
    lesson: "sql-foreign-keys",
    step: "restrict",
    level: 2,
    type: "tradeoff",
    prompt: "order_items points at products. When a product is deleted, what should happen to its order lines?",
    options: [
      { text: "Refuse the delete, so sales history stays", why: "Order lines record what happened; deleting a product shouldn't quietly erase them." },
      { text: "CASCADE, so a product's lines go with it", why: "One wrong DELETE would quietly take the shop's sales history with it." },
      { text: "SET NULL, so each line forgets its product", why: "The lines stay but no longer say what was sold, which spoils the history too." },
    ],
    answer: 0,
  },
  {
    id: "fk-orphans",
    lesson: "sql-foreign-keys",
    step: "orphans",
    level: 2,
    type: "choice",
    prompt: "Before adding a foreign key to a table that already has rows, what should you look for?",
    options: ["Rows that point at nothing", "Rows with a NULL id", "Duplicate rows, found with DISTINCT"],
    answer: 0,
    why: "Every row must pass a new foreign key. A LEFT JOIN whose match comes back NULL finds the rows that wouldn't.",
  },
];
