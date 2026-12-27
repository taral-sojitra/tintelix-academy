import type { Question } from "@tintelix/schema";

export const statelessServicesQuestions: Question[] = [
  {
    id: "stateless-lost-login",
    lesson: "stateless-services",
    step: "lost-login",
    level: 1,
    type: "number",
    prompt: "3 servers each keep their users' sessions in their own memory, and round robin spreads requests across them. What share of requests reach a server that doesn't hold the user's session?",
    answer: 67,
    unit: "%",
    trap: 33,
    why: "A request reaches the one server holding its session only 1 time in 3, so the other 2 in 3, about 67%, are sent back to log in.",
    model: { inputs: {}, output: "lostPct" },
  },
  {
    id: "stateless-login-burst",
    lesson: "stateless-services",
    step: "deploy",
    level: 2,
    type: "choice",
    prompt: "With sticky sessions, a rolling deploy replaces a server that held 5,000 sessions in memory. Logins jump to 2,500 a second for 2 seconds. What's going on?",
    options: ["That server's users were logged out and are signing in again", "A credential-stuffing attack on the login page", "The new server signs people in more slowly"],
    answer: 0,
    why: "The sessions lived only in the old server's memory, so its 5,000 users reach a fresh instance that has never seen them. On a dashboard it looks just like an attack.",
  },
  {
    id: "stateless-fix",
    lesson: "stateless-services",
    step: "shared-store",
    level: 2,
    type: "tradeoff",
    prompt: "Sticky sessions stop lost logins, but every deploy logs out one server's users. What's the lasting fix?",
    options: [
      { text: "Keep sessions in a shared store such as Redis", why: "Any server can then answer any user and the same deploy logs out no one. It costs about 1 ms a request for the extra hop." },
      { text: "Deploy only at night, when few users are logged in", why: "Fewer people notice, but every deploy, scale-in or crash still logs out a whole server's users." },
      { text: "Make sessions last longer before they expire", why: "A longer session still lives in one server's memory, so it vanishes with that server all the same." },
    ],
    answer: 0,
  },
];
