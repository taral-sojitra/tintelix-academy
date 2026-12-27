import type { Question } from "@tintelix/schema";

export const dnsQuestions: Question[] = [
  {
    id: "dns-walk",
    lesson: "net-dns",
    step: "the-walk",
    level: 1,
    type: "order",
    prompt: "Nothing is cached. Put the questions asked to find www.example.com in order.",
    items: ["The laptop asks its resolver", "The resolver asks a root server", "The resolver asks a .com server", "The resolver asks ns1.example.com"],
    why: "Each level only knows the next one down: the root knows who runs .com, .com knows example.com's name server, and that server has the answer.",
  },
  {
    id: "dns-usual-miss",
    lesson: "net-dns",
    step: "cache",
    level: 2,
    type: "choice",
    prompt: "When a resolver's copy of example.com has expired, why does it usually make only one trip, not the full walk from the root?",
    options: ["The root's and .com's answers are cached for days", "Root servers pass the question on to the site's server", "The laptop already knows the site's own name server"],
    answer: 0,
    why: "Every answer is cached for its own TTL. Who runs .com and example.com's name server change rarely, so those last for days; only the last trip is needed.",
  },
  {
    id: "dns-before-move",
    lesson: "net-dns",
    step: "ttl",
    level: 2,
    type: "tradeoff",
    prompt: "A site will move to a new IP address next week. Its DNS answer has a TTL of a day. What should the team do a few days before the move?",
    options: [
      { text: "Lower the TTL to a minute, raise it after the move", why: "Once the old day-long copies run out, resolvers ask every minute, so within a minute of the switch they all have the new address. A longer TTL afterwards brings back fast cached lookups." },
      { text: "Leave it at a day so lookups stay fast", why: "Resolvers keep handing out the old address for up to a day after the move, so visitors reach a server that's gone." },
      { text: "Lower it to a minute and keep it there for good", why: "Changes spread fast, but every resolver asks again each minute: more misses, slower lookups and more load on the name servers." },
    ],
    answer: 0,
  },
];
