import type { Question } from "@tintelix/schema";

export const processesQuestions: Question[] = [
  {
    id: "proc-top-parent",
    lesson: "linux-processes",
    step: "parents",
    level: 2,
    type: "choice",
    prompt: "In ps -ef you follow bash's parent, then that one's parent, and so on up. Where does the chain end?",
    options: ["systemd, PID 1, started first at boot", "sshd, the SSH server that let you log in", "Your own shell, bash, PID 1467"],
    answer: 0,
    why: "bash's parent is your session's sshd, then its privileged half, then the SSH server, then PID 1: systemd, which the kernel starts first.",
  },
  {
    id: "proc-grep-count",
    lesson: "linux-processes",
    step: "grep-finds-itself",
    level: 2,
    type: "choice",
    prompt: "ps aux | grep python3 | wc -l prints 2. How many python3 processes are running?",
    options: ["One; the other line is grep's own", "Two: wc counted two python3 lines", "None; both lines are grep's"],
    answer: 0,
    why: "grep starts at the same moment as ps, so ps lists it too, and its command line holds python3. One line is grep: one python3 is running. pgrep python3 counts it right.",
  },
  {
    id: "proc-top-share",
    lesson: "linux-processes",
    step: "top",
    level: 2,
    type: "choice",
    prompt: "On this two-CPU server, top shows python3 at 99.7% CPU. How much of the whole machine is that?",
    options: ["About half", "Nearly all of it", "About a quarter"],
    answer: 0,
    why: "In top's list, 100% is one whole CPU. With two CPUs, 99.7% is about half the machine, which is why top's %Cpu(s) line shows 50.0.",
  },
];
