import type { Question } from "@tintelix/schema";

export const sshQuestions: Question[] = [
  {
    id: "ssh-which-half",
    lesson: "linux-ssh",
    step: "pair",
    level: 1,
    type: "choice",
    prompt: "Which half of your key pair goes on the server, in ~/.ssh/authorized_keys?",
    options: ["The public key, id_ed25519.pub", "The private key, id_ed25519", "Both halves, so it can check them"],
    answer: 0,
    why: "The public half can go anywhere; the private half never leaves your laptop. Logging in, ssh proves you hold it without sending it.",
  },
  {
    id: "ssh-job-key",
    lesson: "linux-ssh",
    step: "copy-id",
    level: 2,
    type: "order",
    prompt: "Put giving a deploy job its own way in to the server in order.",
    items: [
      "Make a new key pair on the laptop for the job",
      "Log in with a key the server already accepts",
      "Append the new public key to the server's authorized_keys",
      "The job logs in with its private key, which never left the laptop",
    ],
    why: "The new pair is made where the job runs. ssh-copy-id uses your accepted key to add only the .pub file on the server.",
  },
  {
    id: "ssh-host-key",
    lesson: "linux-ssh",
    step: "host-key",
    level: 2,
    type: "tradeoff",
    prompt: "ssh asks whether to trust a server it hasn't met, and shows its key's fingerprint. What do you do?",
    options: [
      { text: "Check it against the admin's, then yes", why: "A matching fingerprint shows it's the real server; once it's filed, ssh refuses if that key ever changes." },
      { text: "Type yes: it's only asked once", why: "Yes without checking trusts whatever answered, an impostor included, and files its key as genuine." },
      { text: "Say no, and log in with a password", why: "No ends the connection: ssh checks the server's key before any login, password or key. And Ubuntu's cloud servers turn passwords off anyway." },
    ],
    answer: 0,
  },
];
