import type { Question } from "@tintelix/schema";

export const sqlInjectionQuestions: Question[] = [
  {
    id: "inj-or-true",
    lesson: "sql-sql-injection",
    step: "or-true",
    level: 2,
    type: "choice",
    prompt: "Someone types ' OR '1'='1 as the email, and the app glues it into WHERE email = '…'. What does the login query find?",
    options: ["Every customer, as '1'='1' is always true", "No one, because that isn't anybody's email", "An error: the quotes don't match"],
    answer: 0,
    why: "The typed quote closes the email, and OR '1'='1' is true for every row, so all 20 customers match and the app signs in as the first.",
  },
  {
    id: "inj-param",
    lesson: "sql-sql-injection",
    step: "plain-text",
    level: 2,
    type: "tradeoff",
    prompt: "How should the login query get the email someone typed?",
    options: [
      { text: "As a $1 parameter, sent apart from the SQL", why: "Postgres never reads the value as SQL, so quotes and semicolons in it are just characters." },
      { text: "Glued in, with its quotes escaped by hand", why: "One forgotten escape or odd character set, and the input is SQL again." },
      { text: "Glued in, after checking it has an @", why: "An attack can contain an @ too; glued in, the text still becomes SQL." },
    ],
    answer: 0,
  },
  {
    id: "inj-numbers",
    lesson: "sql-sql-injection",
    step: "numbers",
    level: 2,
    type: "choice",
    prompt: "A price slider sends 600 for the products query. How should it reach the SQL?",
    options: ["As $1, like any value from outside", "Glued in: a number can't hold a quote", "Quoted as text, which keeps it safe"],
    answer: 0,
    why: "Anything from outside is input, a slider too: a request can send any text in its place. As $1, Postgres reads it as a number.",
  },
];
