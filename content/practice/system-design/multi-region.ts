import type { Question } from "@tintelix/schema";

export const multiRegionQuestions: Question[] = [
  {
    id: "regions-failover-time",
    lesson: "multi-region",
    step: "passive-failover",
    level: 2,
    type: "number",
    prompt: "Mumbai goes dark. Health checks need 3 failures 10 s apart to notice, then promoting the standby in Virginia takes about 60 s. How long do writes stop?",
    answer: 90,
    unit: "s",
    trap: 30,
    why: "30 s to notice plus 60 s to promote: 90 s with no writes anywhere. And clients holding a cached DNS answer move over only once its lifetime runs out.",
    model: { inputs: { mode: 1 }, output: "writesDowntime" },
  },
  {
    id: "regions-active-active",
    lesson: "multi-region",
    step: "active-active",
    level: 3,
    type: "tradeoff",
    prompt: "US users wait 193 ms a round trip to Mumbai, and a Mumbai outage would stop writes for 90 s. What do you change?",
    options: [
      { text: "Serve from both regions, with a rule for clashing writes", why: "US users wait 10 ms, and when Mumbai goes dark there's nothing to promote: US users never notice, and Indian users move to Virginia once their DNS answers expire. Two regions can accept different writes before hearing of each other, so something must decide which wins." },
      { text: "Keep one active region and shorten the DNS lifetime to a few seconds", why: "Clients switch a little sooner, but US users still pay 193 ms and writes still stop while the standby is promoted." },
      { text: "Copy every write to Virginia before confirming it", why: "No writes are lost, but every write in Mumbai now waits for the ocean round trip, and US users still read from far away." },
    ],
    answer: 0,
  },
  {
    id: "regions-lag",
    lesson: "multi-region",
    step: "lag",
    level: 2,
    type: "choice",
    prompt: "A user in India saves a new address in Mumbai. A colleague in the USA loads it from Virginia a moment later and sees the old one. What happened?",
    options: ["The read reached Virginia before the copy did, about 172 ms later", "The save failed in Mumbai and was rolled back", "Virginia's copy is broken and needs a resync"],
    answer: 0,
    why: "Nothing broke: the copy crosses the ocean in about 172 ms, and the read simply arrived first. Had both regions changed the address in that window, a rule like last-writer-wins would silently drop one change.",
  },
];
