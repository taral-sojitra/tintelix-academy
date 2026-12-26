import type { Lesson } from "@tintelix/schema";

export const loggingCheatsheet: Lesson["cheatsheet"] = [
  {
    heading: "Logs",
    text: ["Write JSON lines to standard output and ship them to one log store, so they outlive the pods. Put the request's id on every line: one search then returns one request's story ({requestLines} lines in the example). Mind the volume: {gbPerDay} GB a day in the example."],
  },
  {
    heading: "Metrics",
    text: ["Count rate, errors and duration (as percentiles) for every service; scraped every {scrapeSec} in the example. Metrics are cheap to keep and draw; logs explain one request."],
  },
  {
    heading: "Alerts",
    text: ["Alert on symptoms users feel, and require the condition to hold: {forMin} min in the example gives {falsePages} false pages and finds the incident after {detectSec}."],
  },
];
