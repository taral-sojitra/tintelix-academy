import type { Lesson } from "@tintelix/schema";

export const eventSourcingCheatsheet: Lesson["cheatsheet"] = [
  {
    heading: "Events, not state",
    text: ["Append what happened and never edit it; the current state is the events applied in order (₹{balance} in the example). The events are the history, so the two can't disagree."],
  },
  {
    heading: "Replay and snapshots",
    text: ["Loading replays the events: {eventCount} of them take {loadMs} in the example. A snapshot every {snapshotEvery} events leaves at most {snapTail} to replay ({snapLoadMs}); snapshots are a cache you can rebuild."],
  },
  {
    heading: "Corrections and change",
    text: ["Fix mistakes with new events (a correction of −₹{correction} leaves ₹{corrected}). Version event types, keep old versions readable, and keep erasable personal data out of events or encrypted with a deletable key."],
  },
];
