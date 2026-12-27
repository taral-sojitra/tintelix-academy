import type { Question } from "@tintelix/schema";

export const endpointsQuestions: Question[] = [
  {
    id: "ep-customer-path",
    lesson: "api-endpoints",
    step: "plural-nouns",
    level: 1,
    type: "choice",
    prompt: "Which path names customer 3?",
    options: ["/v1/customers/3", "/v1/customer/3", "/v1/customers/kabir"],
    answer: 0,
    why: "Customer 3 lives in the customers collection, so its path starts with the plural, and ends with its id, not its name.",
  },
  {
    id: "ep-ids-not-names",
    lesson: "api-endpoints",
    step: "ids-not-names",
    level: 2,
    type: "choice",
    prompt: "Why does an item's path hold its id instead of a name?",
    options: ["Names change and can be shared; ids never change", "Ids are shorter, so the URLs load faster", "A name can't be written inside a URL at all"],
    answer: 0,
    why: "Two customers can share a name, and a name can be changed. The id names one item for good, so its path never breaks.",
  },
  {
    id: "ep-order-path",
    lesson: "api-endpoints",
    step: "not-too-deep",
    level: 2,
    type: "tradeoff",
    prompt: "Order 2 belongs to customer 3. What path should order 2 have?",
    options: [
      { text: "/v1/orders/2", why: "It has an id of its own, so it gets a short path of its own; its customer_id says whose it is." },
      { text: "/v1/customers/3/orders/2", why: "Callers would need the customer before they could read an order: one level of nesting is enough." },
      { text: "/v1/customers/3/order-2", why: "It hides the order's id in a name, and the orders collection no longer has a path for its items." },
    ],
    answer: 0,
  },
];
