import type { Question } from "@tintelix/schema";

export const consistencyModelsQuestions: Question[] = [
  {
    id: "consistency-own-post",
    lesson: "consistency-models",
    step: "read-your-writes",
    level: 2,
    type: "tradeoff",
    prompt: "Asha posts, reloads from a replica that hasn't caught up, and her own post is missing. What's the cheapest fix that makes her see it?",
    options: [
      { text: "Read your writes: send her reads to the leader just after she writes", why: "Her own changes are then always there. It promises nothing about other people's writes, which is fine for this problem." },
      { text: "Strong consistency for every read, by every user", why: "It works, but every read by every user pays the trip to the leaders: 70 ms instead of 1 ms here." },
      { text: "Hide each new post until every copy has it", why: "Asha would still miss her own post for up to 300 ms, and so would everyone else." },
    ],
    answer: 0,
  },
  {
    id: "consistency-reply-first",
    lesson: "consistency-models",
    step: "causal",
    level: 2,
    type: "choice",
    prompt: "Ben sees Chen's reply to a post that Ben's replica hasn't received yet. Which guarantee stops that?",
    options: ["Causal consistency", "Read your writes", "Eventual consistency"],
    answer: 0,
    why: "Causal consistency shows a write only after the writes it depends on, so the reply waits for its post. Read your writes covers only your own changes, and eventual promises only that the copies agree in the end.",
  },
  {
    id: "consistency-ladder",
    lesson: "consistency-models",
    step: "recap",
    level: 1,
    type: "order",
    prompt: "Put these guarantees in order, from weakest to strongest.",
    items: ["Eventual", "Read your writes", "Causal", "Strong"],
    why: "Eventual promises only that copies agree once writes stop; read your writes adds your own changes; causal adds cause before effect for everyone; strong means always the latest. Each step up costs more waiting or coordination.",
  },
];
