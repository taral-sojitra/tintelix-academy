import type { Lesson } from "@tintelix/schema";

export const discoveryCheatsheet: Lesson["cheatsheet"] = [
  {
    heading: "Service registry",
    text: ["A live list of instances. Each one registers on start, sends heartbeats and deregisters on a clean stop; the registry drops one whose heartbeats stop. Addresses written in a file instead failed {hardFailed} calls in the example."],
  },
  {
    heading: "Client-side or server-side",
    text: ["Client-side: the caller looks the list up, caches it ({cacheSec} in the example) and balances its own calls. Server-side: the caller uses one stable name, and the platform (DNS and kube-proxy, or a load balancer) picks the instance."],
  },
  {
    heading: "The stale window",
    text: ["A crashed instance gets calls for up to heartbeat timeout + cache: {windowSec} and up to {crashFailed} failed calls in the example. Shorter means more lookups; watching for changes and retrying elsewhere help."],
  },
];
