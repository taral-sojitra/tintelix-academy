import type { Lesson } from "@tintelix/schema";

export const tracingCheatsheet: Lesson["cheatsheet"] = [
  {
    heading: "Traces and spans",
    text: ["A trace is one request as spans with starts, durations and parents. The waterfall shows the slow hop (fraud-check, {slowSelfMs} of {totalMs} in the example) and staircases worth running in parallel ({savedMs} saved)."],
  },
  {
    heading: "Context",
    text: ["The traceparent header carries the trace id and the caller's span id to every service (W3C Trace Context); OpenTelemetry adds it for common clients. A dropped header splits the trace."],
  },
  {
    heading: "Sampling",
    text: ["Head sampling decides up front: {samplePct} keeps {headSlowKept} of {slowPerDay} slow traces in the example. Tail sampling decides afterwards and keeps every slow or failed trace ({tailMb} MB a day for the slow ones and the sample); every span still reaches the collector."],
  },
];
