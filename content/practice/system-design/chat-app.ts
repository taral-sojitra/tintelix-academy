import type { Question } from "@tintelix/schema";

export const chatAppQuestions: Question[] = [
  {
    id: "chat-polls",
    lesson: "chat-app",
    step: "polling",
    level: 1,
    type: "number",
    prompt: "500 million phones each ask the chat server for new messages every 4 seconds. How many million polls a second is that?",
    answer: 125,
    unit: "million a second",
    trap: 500,
    why: "500,000,000 ÷ 4 s = 125 million a second, and about 98% of them come back empty. A message still waits up to 4 s for the next poll.",
    model: { inputs: { mode: 1 }, output: "pollRateM" },
  },
  {
    id: "chat-offline",
    lesson: "chat-app",
    step: "offline",
    level: 2,
    type: "order",
    prompt: "Asha sends Ravi a message while his phone sleeps in the background. Put what happens in order.",
    items: ["The server writes the message to Ravi's durable queue", "The push service wakes Ravi's phone", "His phone reconnects and asks for everything after its last message ID", "The server delivers the message and drops its copy"],
    why: "Storing first means a server crash can't lose the message. A sleeping phone has no open socket, so the push service wakes it, and it catches up from its last ID.",
  },
  {
    id: "chat-order",
    lesson: "chat-app",
    step: "wrap-up",
    level: 2,
    type: "choice",
    prompt: "How does the chat keep each conversation's messages in order?",
    options: ["A message ID the server assigns on arrival, per conversation", "The time on the sending phone's clock, sent with each message", "The order in which the phones reconnect to the server"],
    answer: 0,
    why: "Phone clocks drift and can be set wrong, so order comes from an ID the server hands out as each message arrives.",
  },
];
