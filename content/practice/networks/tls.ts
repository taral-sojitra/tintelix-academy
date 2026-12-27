import type { Question } from "@tintelix/schema";

export const tlsQuestions: Question[] = [
  {
    id: "tls-key-shares",
    lesson: "net-tls",
    step: "key-agreement",
    level: 2,
    type: "choice",
    prompt: "Everyone on the café's Wi-Fi sees both key shares go by. Why can't they work out the key?",
    options: ["Making it needs one side's secret, and those never leave", "The key shares are encrypted with the server's public key", "The key shares travel on a channel the Wi-Fi can't see"],
    answer: 0,
    why: "Each side mixes its own secret with the other's public half. The watchers saw both public halves, but neither secret, and the key needs one.",
  },
  {
    id: "tls-fake-server",
    lesson: "net-tls",
    step: "certificate",
    level: 2,
    type: "choice",
    prompt: "Why can't the café's Wi-Fi do its own key exchange with you and pretend to be example.com?",
    options: ["It lacks the private key behind example.com's certificate", "Browsers refuse key shares that cross public Wi-Fi", "It never sees the key shares that cross its network"],
    answer: 0,
    why: "The server signs the handshake with the private key behind its certificate, and the chain checks up to a root in your browser. Only the real example.com has that key.",
  },
  {
    id: "tls13-first-byte",
    lesson: "net-tls",
    step: "versions",
    level: 2,
    type: "number",
    prompt: "A browser that already knows the server's address opens a new connection to it, a 120 ms round trip away, over TCP with TLS 1.3. How long until the first byte of the page arrives?",
    answer: 360,
    unit: "ms",
    trap: 240,
    why: "One round trip for TCP's handshake, one for TLS 1.3's, one for the request and its answer: 3 × 120 = 360 ms. TLS 1.2 adds a fourth; QUIC saves one.",
    model: { inputs: { mode: 4, rttMs: 120 }, output: "tls13FirstByteMs" },
  },
];
