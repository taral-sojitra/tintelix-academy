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
    step: "ways-to-version",
    level: 2,
    type: "order",
    prompt: "Put the retirement of v1 in order.",
    items: ["v2 ships beside v1", "v1's replies start carrying Deprecation, Sunset and Link, pointing to v2", "Told where to go, apps move their calls to v2", "After the Sunset date, v1 stops answering"],
    why: "v1 keeps working while it says it's going and where to: apps get until the Sunset date to move.",
  },
  {
    id: "ver-v2-filter",
    lesson: "api-versioning",
    step: "migrate",
    level: 2,
    type: "choice",
    prompt: "In v1, Home products at ₹900 or less is max_price=900. Moving that call to v2, what does it send?",
    options: ["max_price=90000, as v2's filters are in paise", "max_price=900, the same as it sent in v1", "max_price=9000, one zero more than v1"],
    answer: 0,
    why: "v2 prices are in paise, and its price filters follow: ₹900 is 90,000 paise. The units follow the version.",
  },
];
