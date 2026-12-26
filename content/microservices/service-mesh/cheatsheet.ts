import type { Lesson } from "@tintelix/schema";

export const meshCheatsheet: Lesson["cheatsheet"] = [
  {
    heading: "Sidecars",
    text: ["A proxy beside each service carries its calls; a control plane configures every proxy. {placesInCode} places to change a retry policy become {placesInMesh} in the example."],
  },
  {
    heading: "Retries, mutual TLS, canaries",
    text: ["Proxy retries hide a bad pod ({failOncePct} failing becomes {failRetriedPct}) and outlier detection ejects it. Mutual TLS proves who's calling. A weighted split sends a canary {canaryPct} of calls."],
  },
  {
    heading: "Cost",
    text: ["Memory per proxy ({sidecarTotalMb} MB across {pods} pods in the example), about {hopAddedMs} a hop, and a control plane to run. A shared library can be enough for a few services."],
  },
];
