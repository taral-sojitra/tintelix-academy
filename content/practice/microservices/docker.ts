import type { Question } from "@tintelix/schema";

export const dockerQuestions: Question[] = [
  {
    id: "docker-layer-order",
    lesson: "ms-docker",
    step: "layers",
    level: 2,
    type: "order",
    prompt: "Put Orders' Dockerfile lines in the order that rebuilds the least, whether the code or the dependencies change.",
    items: ["FROM debian:bookworm-slim", "Add Node 22.11", "COPY package.json and package-lock.json", "RUN npm ci", "COPY the code"],
    why: "Docker reuses a layer while it and every layer below it are unchanged. With the code copied last, a code change rebuilds only that top layer: 2 s, not 92. With Node above the package files, a dependency change doesn't reinstall Node.",
  },
  {
    id: "docker-start-time",
    lesson: "ms-docker",
    step: "container",
    level: 1,
    type: "choice",
    prompt: "Why does a container start in about a second, when a virtual machine takes about 45?",
    options: ["It's a process; there's no second OS to boot", "Its image is compressed smaller than a VM's disk", "Docker keeps a copy of every app already running"],
    answer: 0,
    why: "A container is an ordinary Linux process with its own view of files, network and processes. It shares the host's kernel, so nothing has to boot.",
  },
  {
    id: "docker-memory-limit",
    lesson: "ms-docker",
    step: "limits",
    level: 2,
    type: "choice",
    prompt: "Orders peaks at 420 MB of memory, its container's limit is 400 MB, and the host has no swap. What happens at each peak?",
    options: ["The kernel kills it, with exit code 137", "It slows down but keeps running", "Docker lends it more of the host's memory"],
    answer: 0,
    why: "The cgroup limit is a hard ceiling: past it, the kernel kills the process with the KILL signal, 128 + 9 = 137. Set the limit above the peak.",
  },
];
