import type { Question } from "@tintelix/schema";

export const proxiesVpnsQuestions: Question[] = [
  {
    id: "vpn-detour",
    lesson: "net-proxies-vpns",
    step: "full-tunnel",
    level: 2,
    type: "number",
    prompt: "A site is a 30 ms round trip from you, and also 30 ms from your company's VPN server, which is a 60 ms round trip from you. In a full tunnel, what's your round trip to the site?",
    answer: 90,
    unit: "ms",
    trap: 60,
    why: "Every packet goes to the VPN server first, then on to the site: 60 + 30 = 90 ms, three times the direct trip. A split tunnel would send it straight.",
    model: { inputs: { mode: 2, toVpnMs: 60 }, output: "vpnMs" },
  },
  {
    id: "vpn-split",
    lesson: "net-proxies-vpns",
    step: "split-tunnel",
    level: 2,
    type: "tradeoff",
    prompt: "Staff at cafés need the office's internal apps and spend much of the day on video calls. The company doesn't filter web browsing. Which VPN setup fits?",
    options: [
      { text: "Split tunnel: only office traffic goes through", why: "Calls and pages go straight out, and the VPN server carries only office traffic. The café can see which sites staff visit; that's the cost, and with no filtering wanted, a full tunnel would buy nothing." },
      { text: "Full tunnel: everything goes through the office", why: "Every call and page takes the detour through the office, and its VPN server carries everyone's video, for filtering nobody here wants." },
      { text: "No VPN: give the internal apps public addresses", why: "Every scanner on the internet can now knock on the internal apps; keeping them away is what the VPN was for." },
    ],
    answer: 0,
  },
  {
    id: "vpn-vs-proxy",
    lesson: "net-proxies-vpns",
    step: "proxy",
    level: 1,
    type: "choice",
    prompt: "The browser is set to use a proxy, and the laptop also runs a mail app and a game. Which traffic goes through the proxy?",
    options: ["Only the browser's connections", "Every app's packets", "Only the office's traffic"],
    answer: 0,
    why: "A proxy works per application: only programs set up to use it send their requests there. Moving every app's packets is what a VPN does.",
  },
];
