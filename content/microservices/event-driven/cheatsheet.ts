import type { Lesson } from "@tintelix/schema";

export const eventDrivenCheatsheet: Lesson["cheatsheet"] = [
  {
    heading: "Events, not calls",
    text: ["Publish what happened (OrderPlaced) and let subscribers react: the publisher knows {eventKnows} of them instead of {syncKnows}, and a new reader joins without a change. Chains of events are choreography: easy to extend, harder to follow."],
  },
  {
    heading: "Thin or fat",
    text: ["Thin: ids only ({thinBytes} bytes), so readers call back ({callbackRate} calls a minute in the example). Fat: the data readers need ({fatBytes} bytes) and no calls back, but a wider contract to keep."],
  },
  {
    heading: "At least once",
    text: ["Brokers redeliver after failures: {dupPct} of events delivered twice is {dupPerDay} duplicates a day in the example. Give every event an id and make readers skip ids they've handled."],
  },
];
