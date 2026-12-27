import type { Question } from "@tintelix/schema";

export const versioningQuestions: Question[] = [
  {
    id: "ver-what-breaks",
    lesson: "api-versioning",
    step: "breaking-change",
    level: 1,
    type: "choice",
    prompt: "Which change to the products API needs a new version?",
    options: ["Turning price from a number into an object", "Adding a new weight field to every product", "Fixing a typo in one product's description"],
    answer: 0,
    why: "Apps that read price as a number break when it becomes an object. Adding a field breaks nothing; renaming, removing or retyping one does.",
  },
  {
    id: "ver-retiring-v1",
    lesson: "api-versioning",
    step: "deprecation",
    level: 2,
    type: "order",
    prompt: "Put the retirement of v1 in order.",
    items: ["v2 ships beside v1", "v1's replies carry Deprecation, Sunset and Link headers", "Apps move their calls to v2, one at a time", "After the Sunset date, v1 stops answering"],
    why: "v1 keeps working while it says it's going and where to: apps get until the Sunset date to move.",
  },
  {
    id: "ver-v2-filter",
    lesson: "api-versioning",
    step: "migrate",
    level: 2,
    type: "choice",
    prompt: "In v1, Books at ₹600 or less is max_price=600. Moving that call to v2, what does it send?",
    options: ["max_price=60000, as v2's filters are in paise", "max_price=600, the same as it sent in v1", "max_price=6, counted in hundreds of rupees"],
    answer: 0,
    why: "v2 prices are in paise, and its price filters follow: ₹600 is 60,000 paise. The units follow the version.",
  },
];
