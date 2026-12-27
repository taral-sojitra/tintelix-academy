import type { Question } from "@tintelix/schema";

export const nearbyFriendsQuestions: Question[] = [
  {
    id: "nearby-polling",
    lesson: "nearby-friends",
    step: "it-breaks",
    level: 2,
    type: "number",
    prompt: "40 million people share their location, and every 20 seconds each phone fetches the latest location of each of its 150 friends, one database read per friend. How many reads a second is that?",
    answer: 300000000,
    unit: "a second",
    trap: 2000000,
    why: "40,000,000 × 150 ÷ 20 s = 300 million reads a second, mostly finding friends who haven't moved or are far away. Asking is the wrong direction.",
    model: { inputs: { mode: 2 }, output: "dbReads" },
  },
  {
    id: "nearby-pubsub",
    lesson: "nearby-friends",
    step: "pubsub",
    level: 2,
    type: "tradeoff",
    prompt: "Polling for friends' locations makes 300 million reads a second. What's the better design?",
    options: [
      { text: "Publish updates to each person's channel; send them to friends within 5 km", why: "Work follows what changed: 60 million messages a second, and checking the distance first leaves only 6 million to send to phones." },
      { text: "Poll every 2 minutes instead of every 20 seconds, to cut the reads", why: "Fewer reads, but friends look stuck in place for minutes at a time." },
      { text: "Add database replicas so the 300 million reads are spread out", why: "The reads themselves are the waste: most find nothing new." },
    ],
    answer: 0,
  },
  {
    id: "nearby-gone-quiet",
    lesson: "nearby-friends",
    step: "weak-spots",
    level: 1,
    type: "choice",
    prompt: "A friend's phone runs out of battery while sharing. How does the app stop showing them nearby?",
    options: ["Each cached location expires after about 10 minutes", "The phone sends one last location just before it shuts down", "Their friends must refresh the app to clear the old location"],
    answer: 0,
    why: "A phone out of signal or battery can't say goodbye. An expiry on each cached location drops friends who've gone quiet.",
  },
];
