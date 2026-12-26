import type { Model } from "@tintelix/schema";

const fin = (v: number | undefined, d: number) => (v !== undefined && Number.isFinite(v) ? v : d);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Versions that differ between the laptop and the server: Node, libvips, OpenSSL. */
const ENV_DIFFS = 3;
/** The image's layers, bottom first, in MB: debian:bookworm-slim, Node 22.11, package.json and package-lock.json, npm ci, the app code. */
const LAYERS_MB = [75, 110, 1, 180, 2] as const;
/** Seconds to build the npm ci layer and the code layer. */
const DEPS_BUILD_SEC = 90;
const APP_BUILD_SEC = 2;
/** Orders' memory at its daily peak, and how often it peaks in an hour of busy traffic. */
const PEAK_MB = 420;
const PEAKS_PER_HOUR = 6;
/** The host's memory, of which 90% is left for containers. */
const HOST_GB = 16;

/**
 * Docker. Orders crashes on a server whose versions differ from the laptop's; an image built in layers carries the
 * app and everything it needs except the kernel, so the same bytes run everywhere. Copying the code before npm ci
 * makes every code change rebuild and push the dependencies too. A container is a Linux process with its own view
 * (namespaces) and limits (cgroups): under Orders' 420 MB peak, the kernel kills it with exit code 137.
 * Modes: 0 drift, 1 image, 2 layers, 3 container, 4 limits.
 */
export const dockerModel: Model = {
  defaults: { buildsPerDay: 40, memLimitMb: 512, mode: 0 },
  run(i) {
    const buildsPerDay = Math.round(clamp(fin(i.buildsPerDay, 40), 0, 10_000));
    const memLimitMb = Math.round(clamp(fin(i.memLimitMb, 512), 16, 65_536));
    const mode = clamp(Math.round(fin(i.mode, 0)), 0, 4);
    const [baseMb, runtimeMb, pkgMb, depsMb, appMb] = LAYERS_MB;
    const badRebuildSec = DEPS_BUILD_SEC + APP_BUILD_SEC;
    const badPushMb = pkgMb + depsMb + appMb;
    const overLimit = memLimitMb < PEAK_MB ? 1 : 0;
    return {
      mode,
      dockerStage: mode,
      buildsPerDay,
      memLimitMb,
      envDiffs: ENV_DIFFS,
      envDiffsFixed: 0,
      baseMb,
      runtimeMb,
      pkgMb,
      depsMb,
      appMb,
      imageMb: baseMb + runtimeMb + pkgMb + depsMb + appMb,
      layerCount: LAYERS_MB.length,
      badRebuildSec,
      goodRebuildSec: APP_BUILD_SEC,
      badPushMb,
      goodPushMb: appMb,
      badDailySec: badRebuildSec * buildsPerDay,
      goodDailySec: APP_BUILD_SEC * buildsPerDay,
      badDailyMb: badPushMb * buildsPerDay,
      goodDailyMb: appMb * buildsPerDay,
      innerPid: 1,
      hostPid: 23_514,
      containerStartSec: 1,
      vmBootSec: 45,
      peakMb: PEAK_MB,
      overLimit,
      fitsLimit: 1 - overLimit,
      ordersDown: mode === 4 ? overLimit : 0,
      oomKillsPerHour: PEAKS_PER_HOUR * overLimit,
      exitCode: 137,
      hostGb: HOST_GB,
      perHost: Math.floor((HOST_GB * 1024 * 0.9) / memLimitMb),
    };
  },
};
