import type { Lesson } from "@tintelix/schema";

export const cqrsCheatsheet: Lesson["cheatsheet"] = [
  {
    heading: "Commands and queries",
    text: ["Commands go to a normalized write model that checks the rules; queries go to read models shaped for one screen. In the example, a {joinTables}-table join at {joinMs} becomes a {readMs} lookup, so {joinSec} of database work a minute becomes {readSec}."],
  },
  {
    heading: "Projections",
    text: ["Projectors apply events to each read model; a new screen gets a new projector that replays the log. Read models are disposable: rebuild them from the events."],
  },
  {
    heading: "Lag",
    text: ["Read models are eventually consistent: {lagMs} of lag means {missingPct} of shoppers miss their new order in the example. Show people their own writes from the write's answer."],
  },
];
