import type { Question } from "@tintelix/schema";

export const leaderElectionQuestions: Question[] = [
  {
    id: "leader-waiting-writes",
    lesson: "leader-election",
    step: "election",
    level: 2,
    type: "number",
    prompt: "The leader of 5 servers stops. The followers wait out the 1,000 ms election timeout, then the vote takes about 10 ms. Writes arrive at 2,000 a second. About how many writes wait for the new leader?",
    answer: 2020,
    unit: "writes",
    trap: 20,
    why: "Writes wait about 1,010 ms in all, and 2,000 a second × 1.01 s ≈ 2,020. A shorter timeout fails over sooner, but network blips longer than it start needless elections.",
    model: { inputs: { mode: 1 }, output: "waitingWrites" },
  },
  {
    id: "leader-split",
    lesson: "leader-election",
    step: "partition",
    level: 2,
    type: "choice",
    prompt: "The network splits 5 servers into a group of 3 and a group of 2, and the old leader is in the group of 2. What happens?",
    options: ["The 3 elect a leader and carry on; the old leader's writes don't count", "Both groups keep taking writes and merge them later", "No one takes writes until the network heals again"],
    answer: 0,
    why: "Only a majority, 3 of 5, can elect a leader or commit a write. The old leader reaches only 2, so its writes never count, and there's never more than one leader in a term.",
  },
  {
    id: "leader-fencing",
    lesson: "leader-election",
    step: "fencing",
    level: 3,
    type: "tradeoff",
    prompt: "A leader freezes for 5 s in a garbage-collection pause and a new one is elected. Then the old leader wakes and sends a write it was holding. What stops it overwriting newer data?",
    options: [
      { text: "Storage refuses writes whose term is older than the newest it has seen", why: "The term travels with every write as a fencing token, and the check happens where the write lands, so what the old leader believes doesn't matter: token 33 is refused once storage has seen 34." },
      { text: "The old leader checks that it's still the leader right before it writes", why: "It believes it is. It was frozen, so its view is out of date, and it can be paused again right after checking." },
      { text: "A longer election timeout, so pauses rarely trigger one", why: "Failover gets slower, and a long enough pause still outlasts any timeout." },
    ],
    answer: 0,
  },
];
