/**
 * The small, lesson-free parts of the course the browser still needs. Importing the course index instead pulls every
 * lesson into the page's script, so browser-side code takes these from here (and a lesson through `./lessons`).
 */
export { learnCards } from "./practice/learn";
export { LEETCODE, leetcodeUrl, type LeetCodeProblem } from "./dsa/leetcode";
export { WHICH_PATTERN, WHICH_PATTERN_START, type Answer, type PatternQuestion } from "./dsa/which-pattern";

/** Each subject's title by id, as its outline names it (checked against the outlines by a test). */
export const SUBJECT_TITLES: Record<string, string> = {
  "system-design": "System Design",
  sql: "SQL",
  apis: "APIs",
  linux: "Linux",
  dsa: "DSA",
  networks: "Computer Networks",
  microservices: "Microservices",
};
