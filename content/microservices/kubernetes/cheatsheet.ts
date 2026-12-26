import type { Lesson } from "@tintelix/schema";

export const kubernetesCheatsheet: Lesson["cheatsheet"] = [
  {
    heading: "Desired state",
    text: ["A Deployment says how many pods to run ({replicas} replicas in the example); a control loop keeps it so, and the scheduler places pods on nodes with room."],
  },
  {
    heading: "Failures",
    text: ["A deleted pod is replaced in seconds; a dead node's pods move after about {nodeReplaceSec} by default ({notReadySec} to NotReady, then {evictSec}). Run at least two replicas, spread over nodes."],
  },
  {
    heading: "Services and updates",
    text: ["A Service gives pods one stable name and sends calls only to ready pods. A rolling update keeps at least {minReady} ready in the example; old pods get SIGTERM and {graceSec} before SIGKILL."],
  },
];
