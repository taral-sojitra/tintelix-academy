import type { Question } from "@tintelix/schema";

export const switchesRoutersQuestions: Question[] = [
  {
    id: "sw-unknown-mac",
    lesson: "net-switches-routers",
    step: "learning",
    level: 1,
    type: "choice",
    prompt: "A switch gets a frame for a MAC address that isn't in its table yet. What does it do?",
    options: ["Sends it out of every port but the one it came in on", "Drops it until an ARP reply arrives", "Hands it to the router to look up the address"],
    answer: 0,
    why: "It floods: every device sees the frame and only the right one keeps it. The reply teaches the switch that device's port, and flooding stops.",
  },
  {
    id: "sw-gateway-mac",
    lesson: "net-switches-routers",
    step: "router",
    level: 2,
    type: "choice",
    prompt: "A1, at 10.0.1.11/24, sends a packet to B1 at 10.0.2.21. Which destination MAC address does A1 put on the frame?",
    options: ["The router's, its default gateway", "B1's, found with an ARP question", "Switch A's, as it knows every device"],
    answer: 0,
    why: "The mask test says B1 is on another network, so A1 never looks for B1's MAC. It sends to the router, which writes a new Ethernet header for network B.",
  },
  {
    id: "sw-broadcasts",
    lesson: "net-switches-routers",
    step: "layers",
    level: 2,
    type: "choice",
    prompt: "An office network has grown to 2,000 devices, and every ARP and DHCP broadcast reaches all of them. What cuts the broadcasts each device sees?",
    options: ["Split it into subnets joined by routers", "Swap in bigger switches with more ports", "Give each switch a larger MAC address table"],
    answer: 0,
    why: "Switches pass broadcasts to everyone in the network; routers stop them. Smaller networks mean each broadcast reaches a smaller crowd.",
  },
];
