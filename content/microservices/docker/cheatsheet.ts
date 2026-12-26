import type { Lesson } from "@tintelix/schema";

export const dockerCheatsheet: Lesson["cheatsheet"] = [
  {
    heading: "Image",
    text: ["A Dockerfile builds an image in layers: base OS, runtime, dependencies, code ({imageMb} MB in the example). Push it to a registry, and every host pulls the same bytes."],
  },
  {
    heading: "Layer order",
    text: ["Docker reuses a layer when its instruction, the files it copies and every layer below are unchanged: copy the package files and install first, then the code. In the example a code change rebuilds in {goodRebuildSec} instead of {badRebuildSec}."],
  },
  {
    heading: "Containers",
    text: ["A container is a Linux process with namespaces (its own files, network and PIDs) and cgroup limits. Over its memory limit it's killed with exit code {exitCode} (128 + 9). Keep data outside the container."],
  },
];
