import type { Question } from "@tintelix/schema";

export const handshakeQuestions: Question[] = [
  {
    id: "hs-order",
    lesson: "net-handshake",
    step: "syn-synack-ack",
    level: 1,
    type: "order",
    prompt: "Put a new TCP connection's first messages in order, up to the first byte of the page.",
    items: ["Browser sends SYN with its starting number", "Server sends SYN-ACK with its own number", "Browser sends ACK, with the GET request in it", "Server sends back the first byte of the page"],
    why: "SYN and SYN-ACK swap starting numbers; the ACK confirms the server's and can carry the request, so the page starts coming back after two round trips.",
  },
  {
    id: "hs-first-byte",
    lesson: "net-handshake",
    step: "one-round-trip",
    level: 2,
    type: "number",
    prompt: "A server is a 150 ms round trip away. A browser opens a new TCP connection, with no encryption, and asks for a page. How long until the first byte of the page arrives?",
    answer: 300,
    unit: "ms",
    trap: 150,
    why: "One round trip for SYN and SYN-ACK, then the request rides with the ACK and its answer takes a second round trip: 2 × 150 = 300 ms. Half the wait is setup.",
    model: { inputs: { mode: 2, rttMs: 150 }, output: "firstByteMs" },
  },
  {
    id: "hs-pool",
    lesson: "net-handshake",
    step: "reuse",
    level: 2,
    type: "choice",
    prompt: "Why does an app server keep a pool of open database connections?",
    options: ["A new connection pays a handshake before its first query", "A database connection can only carry a single query", "Queries on a pooled connection skip the database's checks"],
    answer: 0,
    why: "Each fresh connection costs a round trip, or more with encryption, before any work. A pool pays that once and lends the connection out again and again.",
  },
];
