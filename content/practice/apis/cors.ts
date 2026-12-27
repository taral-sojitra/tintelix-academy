import type { Question } from "@tintelix/schema";

export const corsQuestions: Question[] = [
  {
    id: "cors-curl",
    lesson: "api-cors",
    step: "servers-ignore-it",
    level: 1,
    type: "choice",
    prompt: "A script on a server calls the shop API with curl and no Origin header. Does CORS stop it?",
    options: ["No: only browsers enforce CORS", "Yes: no Origin, so it's refused", "Yes, unless the server's address is allowed"],
    answer: 0,
    why: "CORS stops other sites' pages reading replies in a user's browser. It keeps nobody out of the API: keys and tokens do that.",
  },
  {
    id: "cors-refused-preflight",
    lesson: "api-cors",
    step: "preflight-refused",
    level: 2,
    type: "choice",
    prompt: "A preflight from quiz.example for a PATCH gets 204, but no Access-Control-Allow headers. What does the browser do?",
    options: ["It never sends the PATCH at all", "It sends the PATCH, as 204 is a success", "It sends the PATCH but hides the reply"],
    answer: 0,
    why: "A 2xx status isn't permission; the Allow headers are. With none, the browser treats the preflight as a no and stops there.",
  },
  {
    id: "cors-no-preflight",
    lesson: "api-cors",
    step: "which-need-it",
    level: 2,
    type: "choice",
    prompt: "Which request from the admin site's page goes out without a preflight first?",
    options: ["GET /v1/products/3 with no extra headers", "PATCH /v1/customers/3 with a JSON body", "GET /v1/reports/sales with Authorization"],
    answer: 0,
    why: "A GET with only simple headers goes straight out, and the browser checks the reply. A PATCH, a JSON body or Authorization is asked first.",
  },
];
