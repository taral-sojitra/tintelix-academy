import type { Question } from "@tintelix/schema";

export const webCrawlerQuestions: Question[] = [
  {
    id: "crawler-pages-a-second",
    lesson: "web-crawler",
    step: "the-ask",
    level: 1,
    type: "number",
    prompt: "A crawler must fetch 2 billion pages a month so none is more than 30 days old. About how many pages a second is that?",
    answer: 772,
    unit: "a second",
    trap: 23148,
    why: "2,000,000,000 ÷ (30 × 86,400 s) ≈ 772 a second. A fetch takes about half a second, so about 386 are in flight at once.",
    model: { inputs: {}, output: "pageRate" },
  },
  {
    id: "crawler-frontier",
    lesson: "web-crawler",
    step: "frontier",
    level: 2,
    type: "choice",
    prompt: "How does the URL frontier keep the crawler polite to each site while staying fast overall?",
    options: ["One queue per site, each released only once its delay has passed", "One shared queue, with every fetcher slowed to one request a second", "Each fetcher works through one whole site before moving to another"],
    answer: 0,
    why: "Any one site gets at most 1 request a second, and fetchers take whichever site is ready. To keep 386 fetches busy at that pace, the crawler works on about 772 sites at once.",
  },
  {
    id: "crawler-url-seen",
    lesson: "web-crawler",
    step: "url-seen",
    level: 2,
    type: "tradeoff",
    prompt: "Each page yields about 40 links, and 90% point to pages the crawler already knows. How should it check a link against the 5 billion URLs it has seen?",
    options: [
      { text: "A Bloom filter of every URL seen", why: "About 6 GB at a 1% false-positive rate. A false positive only skips a page until the next crawl." },
      { text: "An exact set holding every one of the 5 billion URLs", why: "About 80 GB of memory, to avoid an occasional skip that the next crawl fixes anyway." },
      { text: "No check: fetch every link and drop duplicates afterwards", why: "Nine fetches in ten would be wasted, and sites would see the same pages requested again and again." },
    ],
    answer: 0,
  },
];
