import type { Question } from "@tintelix/schema";

export const firewallsQuestions: Question[] = [
  {
    id: "fw-stateful-reply",
    lesson: "net-firewalls",
    step: "stateful",
    level: 2,
    type: "choice",
    prompt: "A firewall lets in only TCP to port 443. The web server checks an update server for updates, and the reply comes back to port 51000. How does a stateful firewall let it in without opening 51000 to everyone?",
    options: ["It matches a connection the server opened", "It allows any packet coming from port 443", "It asks the web server whether to allow it"],
    answer: 0,
    why: "It remembers every connection started inside, so the reply matches one and gets in. A stranger's packet to port 51000 matches nothing and is dropped.",
  },
  {
    id: "fw-rule-set",
    lesson: "net-firewalls",
    step: "default-deny",
    level: 2,
    type: "tradeoff",
    prompt: "The server runs a website on 443, SSH for its admin on 22 and a database on 5432. Which rule set should its firewall use?",
    options: [
      { text: "Allow 443 to all, 22 from the office, drop the rest", why: "The database, or a program started by mistake, isn't reachable until someone writes a rule for it." },
      { text: "Allow everything, and drop ports known to be risky", why: "It fails the first time someone misses one: a database left on its default port is open to every scanner." },
      { text: "Drop everything, including the website's port 443", why: "Nothing gets in, scanners included, but neither do the customers the website is for." },
    ],
    answer: 0,
  },
  {
    id: "fw-sql-injection",
    lesson: "net-firewalls",
    step: "kinds",
    level: 2,
    type: "choice",
    prompt: "A firewall lets HTTPS through to the web server. Which kind of firewall can also block an SQL injection hidden in a request?",
    options: ["A web application firewall, which reads HTTP", "A stateful firewall that remembers connections", "A firewall that allows the office's addresses"],
    answer: 0,
    why: "An attack on port 443 has normal-looking addresses, ports and connection state. Only a layer 7 firewall reads the HTTP request itself.",
  },
];
