import type { Model } from "@tintelix/schema";

const fin = (v: number | undefined, d: number) => (v !== undefined && Number.isFinite(v) ? v : d);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Nodes in the cluster. */
const NODES = 3;
/** Run by hand: copies wanted, copies left when node-3 dies, and how long a person takes to fix it at 03:00. */
const BY_HAND_WANTED = 3;
const MANUAL_FIX_SEC = 40 * 60;
/** A deleted pod's replacement, scheduled and started from a cached image. */
const POD_REPLACE_SEC = 5;
/** Kubernetes defaults: NotReady after 50 s without a node status update, pods evicted 300 s later. */
const NOT_READY_SEC = 50;
const EVICT_SEC = 300;
/** A new pod starting and passing its readiness probe, in a rolling update. */
const POD_READY_SEC = 20;
/** terminationGracePeriodSeconds: SIGTERM, this long, then SIGKILL. */
const GRACE_SEC = 30;

/**
 * Kubernetes. Three Orders containers run by hand on three servers: when one dies, nothing moves it. A Deployment
 * keeps `replicas` pods running: a deleted pod is replaced in seconds; a dead node's pods move after 50 + 300 s.
 * Pods spread over the 3 nodes, node-3 taking ceil(r / 3) of them, and node-3 is the one that dies. A Service gives
 * the pods one stable name; a rolling update with one extra pod keeps `replicas − maxUnavailable` ready.
 * Modes: 0 by hand, 1 desired state, 2 self-healing, 3 Service, 4 rolling update.
 */
export const kubernetesModel: Model = {
  defaults: { replicas: 3, maxUnavailable: 0, mode: 0 },
  run(i) {
    const replicas = Math.round(clamp(fin(i.replicas, 3), 1, 9));
    const maxUnavailable = Math.round(clamp(fin(i.maxUnavailable, 0), 0, 9));
    const mode = clamp(Math.round(fin(i.mode, 0)), 0, 4);
    const podsN3 = Math.ceil(replicas / NODES);
    const podsN2 = Math.ceil((replicas - 1) / NODES);
    const leftPods = replicas - podsN3;
    const nodeReplaceSec = NOT_READY_SEC + EVICT_SEC;
    const unavailableAllowed = Math.min(maxUnavailable, replicas);
    return {
      mode,
      k8sStage: mode,
      replicas,
      maxUnavailable,
      nodes: NODES,
      byHandWanted: BY_HAND_WANTED,
      byHandRunning: BY_HAND_WANTED - 1,
      manualFixSec: MANUAL_FIX_SEC,
      podReplaceSec: POD_REPLACE_SEC,
      notReadySec: NOT_READY_SEC,
      evictSec: EVICT_SEC,
      nodeReplaceSec,
      podsN1: replicas - podsN3 - podsN2,
      podsN2,
      podsN3,
      lostPods: podsN3,
      leftPods,
      capacityLeftPct: Math.round((leftPods / replicas) * 100),
      outageSec: leftPods === 0 ? nodeReplaceSec : 0,
      noPodsLeft: leftPods === 0 ? 1 : 0,
      healTwo: podsN3 >= 2 ? 1 : 0,
      unavailableAllowed,
      minReady: replicas - unavailableAllowed,
      rolloutSec: Math.ceil(replicas / (unavailableAllowed + 1)) * POD_READY_SEC,
      graceSec: GRACE_SEC,
      node3Down: mode === 0 || mode === 2 ? 1 : 0,
    };
  },
};
