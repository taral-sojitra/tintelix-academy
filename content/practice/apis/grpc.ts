import type { Question } from "@tintelix/schema";

export const grpcQuestions: Question[] = [
  {
    id: "grpc-small-messages",
    lesson: "api-grpc",
    step: "bytes",
    level: 2,
    type: "choice",
    prompt: "Why is a Protocol Buffers message smaller than the same data as JSON?",
    options: ["Field numbers travel, not field names", "It's compressed before it's sent", "It leaves out every string field"],
    answer: 0,
    why: "08 means field 1, not \"id\". Names never travel, so messages are small, but unreadable without the .proto.",
  },
  {
    id: "grpc-why-connect",
    lesson: "api-grpc",
    step: "connect-call",
    level: 2,
    type: "choice",
    prompt: "Why does the shop also serve its .proto services over Connect?",
    options: ["Browsers can't send raw gRPC calls", "Connect messages are smaller than protobuf ones", "gRPC needs a separate .proto for each language"],
    answer: 0,
    why: "Browsers can't send raw gRPC, so Connect serves the same .proto services over plain HTTP: the same path, with JSON bodies.",
  },
  {
    id: "grpc-fit",
    lesson: "api-grpc",
    step: "when-grpc",
    level: 2,
    type: "tradeoff",
    prompt: "A company's own Go and Java services call each other thousands of times a second. What should they use?",
    options: [
      { text: "gRPC, generated from one shared .proto", why: "Each language gets generated code from one contract, with small messages and streams over HTTP/2." },
      { text: "REST with JSON, a client written by hand on each side", why: "It works, but each side keeps its own client in step by hand, and the messages are bigger." },
      { text: "GraphQL, with each service choosing its fields", why: "It's built for clients picking fields for screens, not fixed calls between your own services." },
    ],
    answer: 0,
  },
];
