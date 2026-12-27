import type { Question } from "@tintelix/schema";

export const clickAggregationQuestions: Question[] = [
  {
    id: "clicks-twice",
    lesson: "click-aggregation",
    step: "it-breaks",
    level: 1,
    type: "number",
    prompt: "8 billion ad clicks arrive a day, and phones retrying slow replies make 0.5% of them arrive twice. Counted as they come, how many million clicks a day are billed twice?",
    answer: 40,
    unit: "million a day",
    trap: 4000,
    why: "0.5% of 8,000,000,000 is 40,000,000: 40 million clicks a day billed twice, unless each click carries an ID that lets repeats be dropped.",
    model: { inputs: { mode: 2 }, output: "dupsM" },
  },
  {
    id: "clicks-path",
    lesson: "click-aggregation",
    step: "wrap-up",
    level: 2,
    type: "order",
    prompt: "Put a click's path from the API to a billing row in order.",
    items: ["The API appends the click to a log partitioned by ad", "An aggregator drops it if its click ID was seen recently", "It adds the click to its ad's one-minute window, by when it happened", "Once the watermark passes the window's end, one row per ad is written"],
    why: "Logging first keeps the API fast and loses nothing. Dropping repeated IDs keeps retries from counting twice, windows go by click time, and the watermark decides when a minute is finished.",
  },
  {
    id: "clicks-watermark",
    lesson: "click-aggregation",
    step: "watermark",
    level: 3,
    type: "tradeoff",
    prompt: "Clicks that happened at 12:00 are still arriving after 12:01. When should the 12:00 window close?",
    options: [
      { text: "When the watermark passes 12:01, sending later clicks to a correction path", why: "The watermark is the latest click time seen minus a 30 s slack, so most stragglers make it in, and the 1.6% that arrive even later are corrected, not dropped." },
      { text: "At 12:01 by the clock, so every count is out within the minute", why: "Clicks still on their way are dropped or land in the wrong minute." },
      { text: "Keep every window open for a whole day so no click is ever late", why: "Counts would reach dashboards a day late, with a day of windows held in memory." },
    ],
    answer: 0,
  },
];
