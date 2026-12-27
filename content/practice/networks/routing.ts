import type { Question } from "@tintelix/schema";

export const routingQuestions: Question[] = [
  {
    id: "route-longest-match",
    lesson: "net-routing",
    step: "the-table",
    level: 2,
    type: "choice",
    prompt: "R2's table: 0.0.0.0/0 to R3, 198.51.100.0/24 to R4, 198.51.100.128/25 to R5. Where does a packet for 198.51.100.77 go?",
    options: ["To R4: the /24 is the longest match", "To R5: the /25 is the longest route", "To R3: the default route catches it"],
    answer: 0,
    why: ".77 is below 128, so the /25 (198.51.100.128 to .255) doesn't match. The /24 and the default both do, and the /24 is longer, so R4.",
  },
  {
    id: "route-default",
    lesson: "net-routing",
    step: "default-route",
    level: 1,
    type: "choice",
    prompt: "A home router's table has two lines: the home network, and 0.0.0.0/0 to the ISP. Where does a packet for a server in Japan go?",
    options: ["Out the default route to the ISP", "Nowhere: no route matches it", "To every device at home"],
    answer: 0,
    why: "0.0.0.0/0 matches every address, so anything not on the home network goes to the ISP. Only big backbone routers carry the full table, with no default.",
  },
  {
    id: "route-traceroute",
    lesson: "net-routing",
    step: "traceroute",
    level: 2,
    type: "choice",
    prompt: "How does traceroute learn the address of the third router on the path?",
    options: ["It sends a packet with TTL 3; that router drops it and replies", "It asks the second router for a copy of its routing table", "It reads a list of routers recorded in the server's reply"],
    answer: 0,
    why: "Each router lowers the TTL; the one that takes it to 0 drops the packet and sends back \"time exceeded\" from its own address, revealing itself and its round trip.",
  },
];
