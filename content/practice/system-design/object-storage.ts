import type { Question } from "@tintelix/schema";

export const objectStorageQuestions: Question[] = [
  {
    id: "objects-busy-workers",
    lesson: "object-storage",
    step: "through-app",
    level: 2,
    type: "number",
    prompt: "Phones upload 200 photos a second through the app. Each upload takes 8 s on the phone's link and holds an app worker the whole time. How many workers are busy at once?",
    answer: 1600,
    unit: "workers",
    trap: 200,
    why: "By Little's law, busy workers = arrivals × time held: 200 × 8 = 1,600. At 100 workers a server, that's 16 servers just to move bytes the app never reads.",
    model: { inputs: {}, output: "busyWorkers" },
  },
  {
    id: "objects-signed-url",
    lesson: "object-storage",
    step: "signed-url",
    level: 2,
    type: "tradeoff",
    prompt: "Uploads pass through the app on their way to object storage, keeping 16 servers busy. What's better?",
    options: [
      { text: "Sign a short-lived URL so the phone uploads straight to storage", why: "Signing takes 5 ms, so 1 server handles 200 uploads a second. Keep the expiry to minutes and limit the size and type it allows." },
      { text: "Add app servers as uploads grow, one per 100 workers", why: "You keep paying for servers that only pass bytes along, and add more with every rise in uploads." },
      { text: "Compress each photo on the app server before storing it", why: "The full bytes still have to reach the app first, so the workers still wait on slow phone links." },
    ],
    answer: 0,
  },
  {
    id: "objects-multipart",
    lesson: "object-storage",
    step: "multipart",
    level: 1,
    type: "choice",
    prompt: "Why upload a 2,000 MB video from a phone as a multipart upload?",
    options: ["A dropped connection loses only the part in flight", "It compresses the video into smaller pieces", "It lets the app server check each part of the video first"],
    answer: 0,
    why: "Sent as one request, a drop at 90% means sending 1,800 MB again. In 100 MB parts, only the part in flight is lost: 100 MB, about 3 minutes.",
  },
];
