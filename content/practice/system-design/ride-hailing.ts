import type { Question } from "@tintelix/schema";

export const rideHailingQuestions: Question[] = [
  {
    id: "rides-pings",
    lesson: "ride-hailing",
    step: "the-ask",
    level: 1,
    type: "number",
    prompt: "5 million drivers on shift each send their location every 4 seconds. How many location writes a second is that?",
    answer: 1250000,
    unit: "a second",
    trap: 1389,
    why: "5,000,000 ÷ 4 s = 1,250,000 a second, against about 1,389 trip writes: pings outnumber trip writes about 900 to one.",
    model: { inputs: {}, output: "pingRate" },
  },
  {
    id: "rides-match",
    lesson: "ride-hailing",
    step: "claim",
    level: 2,
    type: "order",
    prompt: "Put matching a rider to a driver in order.",
    items: ["Look up free drivers in the rider's cell and its neighbours", "Rank them by arrival time", "Claim the best one with an atomic change", "Offer the trip to that driver"],
    why: "Claiming before offering means two riders can never both be told they have the same driver: the second claim fails and moves on to the next candidate.",
  },
  {
    id: "rides-tunnel",
    lesson: "ride-hailing",
    step: "weak-spots",
    level: 2,
    type: "tradeoff",
    prompt: "Mid-trip, a driver goes into a tunnel and their phone goes silent for minutes. What should the system do?",
    options: [
      { text: "Keep the trip, and reconcile the phone's queued events when it reconnects", why: "Unreachable isn't finished. The trip carries on, and the phone's events catch up when it's back." },
      { text: "Reassign the rider to another nearby driver whose phone can still be reached", why: "The rider is already in the car, so reassigning wrecks a trip that's going fine." },
      { text: "End the trip at the last position the phone reported", why: "The fare and the record would be wrong: the trip hasn't finished." },
    ],
    answer: 0,
  },
];
