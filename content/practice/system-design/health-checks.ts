import type { Question } from "@tintelix/schema";

export const healthChecksQuestions: Question[] = [
  {
    id: "health-before-ejection",
    lesson: "health-checks",
    step: "heartbeats",
    level: 2,
    type: "number",
    prompt: "10 servers share 800 requests a second. One dies silently. The balancer checks every 5 s and takes a server out after 2 missed checks. About how many requests fail before the dead server is out?",
    answer: 800,
    unit: "requests",
    trap: 8000,
    why: "2 misses × 5 s = 10 s to notice. The dead server gets its tenth share, 80 a second, so 10 × 80 = 800 requests fail first. Only that one server's share fails, not all 800 a second.",
    model: { inputs: {}, output: "lostBefore" },
  },
  {
    id: "health-cascade",
    lesson: "health-checks",
    step: "cascade",
    level: 3,
    type: "order",
    prompt: "At the evening peak, each server is close to the load at which it starts missing its health checks. Put the cascade in order.",
    items: ["One server stalls in a long garbage-collection pause", "It misses its checks and the balancer ejects it", "Its share lands on the other 9, pushing each past what it can answer in time", "They miss their checks too and are ejected", "Every request fails"],
    why: "Nothing was wrong with the other servers. The checks removed capacity faster than the rest could absorb it, which is why balancers cap how much of the fleet may be out at once.",
  },
  {
    id: "health-alive-or-ready",
    lesson: "health-checks",
    step: "recap",
    level: 2,
    type: "choice",
    prompt: "A server loses its connection to the database, so its process is running but it can't serve requests right now. What should happen to that server?",
    options: ["Take it out of rotation, without restarting it", "Restart its process right away", "Leave it in rotation: its process is still alive and running"],
    answer: 0,
    why: "Keep two questions apart: is the process alive, and can it serve right now? A lost database connection answers only the second. A restart doesn't fix a database problem, and leaving it in rotation fails its requests.",
  },
];
