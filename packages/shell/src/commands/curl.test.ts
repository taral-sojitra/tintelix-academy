import { createShop, requestFromParts } from "@tintelix/api";
import { describe, expect, it } from "vitest";
import { createShell } from "../shell";

const outcome = (r: { stdout: string; stderr: string; exit: number }) => [r.stdout, r.stderr, r.exit];
const shop = (method: string, path: string, headers: [string, string][] = [], body = "") => createShop().handle(requestFromParts(method, path, headers, body));
const METER = "  % Total    % Received % Xferd  Average Speed   Time    Time     Time  Current\n                                 Dload  Upload   Total   Spent    Left  Speed\n";

describe("curl", () => {
  it("gets JSON from the shop API on port 3000", () => {
    const sh = createShell();
    expect(outcome(sh.run("curl http://localhost:3000/v1/products/3"))).toEqual([shop("GET", "/v1/products/3").body, "", 0]);
    expect(sh.run("curl localhost:3000/v1/products/3").stdout).toBe(shop("GET", "/v1/products/3").body);
    expect(sh.run("which curl").stdout).toBe("/usr/bin/curl\n");
  });

  it("shows headers with -i, with Express's own and nginx's in front on port 80", () => {
    const sh = createShell();
    const body = shop("GET", "/v1/products/3").body;
    const direct = sh.run("curl -i http://localhost:3000/v1/products/3").stdout;
    expect(direct).toBe(`HTTP/1.1 200 OK\nContent-Type: application/json\nETag: "b75da9e8"\nCache-Control: no-cache\nContent-Length: ${body.length}\nDate: Sun, 01 Nov 2026 10:00:00 GMT\nConnection: keep-alive\nKeep-Alive: timeout=5\n\n${body}`);
    const proxied = sh.run("curl -i http://localhost/v1/products/3").stdout;
    expect(proxied).toBe(`HTTP/1.1 200 OK\nServer: nginx/1.24.0 (Ubuntu)\nDate: Sun, 01 Nov 2026 10:00:00 GMT\nContent-Type: application/json\nContent-Length: ${body.length}\nConnection: keep-alive\nETag: "b75da9e8"\nCache-Control: no-cache\n\n${body}`);
    expect(sh.run("curl -I http://localhost/v1/products/3").stdout).toBe(proxied.slice(0, proxied.indexOf("\n\n") + 2));
    const lb = sh.run("curl -i https://api.tintelix.app/v1/products/3").stdout;
    expect(lb.split("\n").slice(0, 5)).toEqual(["HTTP/2 200 ", "date: Sun, 01 Nov 2026 10:00:00 GMT", "content-type: application/json", `content-length: ${body.length}`, "server: nginx/1.24.0 (Ubuntu)"]);
  });

  it("fails as curl does when the API stops (Review Focus 5)", () => {
    const sh = createShell();
    sh.run("sudo systemctl stop shop-api");
    expect(outcome(sh.run("curl http://localhost:3000/v1/products"))).toEqual(["", "curl: (7) Failed to connect to localhost port 3000 after 0 ms: Couldn't connect to server\n", 7]);
    expect(sh.run("curl -s -o /dev/null -w '%{http_code}\\n' http://localhost/v1/products").stdout).toBe("502\n");
    expect(sh.run("curl http://localhost/v1/products").stdout).toBe("<html>\n<head><title>502 Bad Gateway</title></head>\n<body>\n<center><h1>502 Bad Gateway</h1></center>\n<hr><center>nginx/1.24.0 (Ubuntu)</center>\n</body>\n</html>\n");
    sh.run("sudo systemctl start shop-api");
    expect(sh.run("curl -s -o /dev/null -w '%{http_code}\\n' http://localhost/v1/products").stdout).toBe("200\n");
    sh.run("sudo systemctl stop nginx");
    expect(sh.run("curl -s http://localhost/v1/products").exit).toBe(7);
  });

  it("reports status codes with -w, and fails on them with -f", () => {
    const sh = createShell();
    expect(sh.run("curl -s -o /dev/null -w '%{http_code}\\n' http://localhost/v1/products/999").stdout).toBe("404\n");
    expect(outcome(sh.run("curl -f http://localhost:3000/v1/products/999"))).toEqual(["", "curl: (22) The requested URL returned error: 404\n", 22]);
    expect(outcome(sh.run("curl -sf http://localhost:3000/v1/products/999"))).toEqual(["", "", 22]);
    expect(sh.run("curl -s -w ' %{size_download}\\n' http://localhost:3000/v1/products/3").stdout).toBe(`${shop("GET", "/v1/products/3").body} ${shop("GET", "/v1/products/3").body.length}\n`);
  });

  it("posts JSON, and the server's shop remembers it", () => {
    const sh = createShell();
    const json = '{"name":"Ada","email":"ada@example.com"}';
    const want = shop("POST", "/v1/customers", [["Content-Type", "application/json"]], json);
    expect(sh.run(`curl -s --json '${json}' http://localhost:3000/v1/customers`).stdout).toBe(want.body);
    expect(sh.run("curl -s http://localhost:3000/v1/customers/21").stdout).toContain('"name":"Ada"');
    expect(sh.run("curl -s -X DELETE http://localhost:3000/v1/customers/21 -w '%{http_code}'").stdout).toMatch(/20[04]$/);
  });

  it("prints its progress meter when its output isn't the terminal", () => {
    const sh = createShell();
    const body = shop("GET", "/v1/products/3").body;
    const piped = sh.run("curl http://localhost:3000/v1/products/3 | wc -c");
    expect(piped.stdout).toBe(`${body.length}\n`);
    expect(piped.stderr).toMatch(new RegExp(`^${METER.replace(/[%]/g, "%")}100 +${body.length}  100 +${body.length}    0     0 +\\d+      0 --:--:-- --:--:-- --:--:-- +\\d+\\n$`));
    expect(sh.run("curl -s http://localhost:3000/v1/products/3 | wc -c").stderr).toBe("");
    const saved = sh.run("curl -o ~/p.json http://localhost:3000/v1/products/3");
    expect([saved.stdout, saved.stderr.startsWith(METER)]).toEqual(["", true]);
    expect(sh.run("cat ~/p.json").stdout).toBe(body);
    sh.run("cd /tmp && curl -sO http://localhost:3000/v1/products");
    expect(sh.run("ls /tmp/products").exit).toBe(0);
  });

  it("shows the conversation with -v", () => {
    const r = createShell().run("curl -v http://localhost:3000/v1/products/3");
    expect(r.stderr.split("\n").slice(0, 11)).toEqual(["* Host localhost:3000 was resolved.", "* IPv6: (none)", "* IPv4: 127.0.0.1", "*   Trying 127.0.0.1:3000...", "* Connected to localhost (127.0.0.1) port 3000", "> GET /v1/products/3 HTTP/1.1", "> Host: localhost:3000", "> User-Agent: curl/8.5.0", "> Accept: */*", "> ", "< HTTP/1.1 200 OK"]);
    expect(r.stderr.endsWith("< \n* Connection #0 to host localhost left intact\n")).toBe(true);
  });

  it("names the other failures as curl does", () => {
    const sh = createShell();
    expect(outcome(sh.run("curl http://nosuch.invalid/"))).toEqual(["", "curl: (6) Could not resolve host: nosuch.invalid\n", 6]);
    expect(outcome(sh.run("curl http://localhost:8080/"))).toEqual(["", "curl: (7) Failed to connect to localhost port 8080 after 0 ms: Couldn't connect to server\n", 7]);
    expect(outcome(sh.run("curl http://10.0.1.25:3000/"))).toEqual(["", "curl: (7) Failed to connect to 10.0.1.25 port 3000 after 0 ms: Couldn't connect to server\n", 7]);
    expect(outcome(sh.run("curl http://localhost:22/"))).toEqual(["", "curl: (1) Received HTTP/0.9 when not allowed\n", 1]);
    expect(outcome(sh.run("curl http://localhost:5432/"))).toEqual(["", "curl: (52) Empty reply from server\n", 52]);
    expect(outcome(sh.run("curl"))).toEqual(["", "curl: try 'curl --help' or 'curl --manual' for more information\n", 2]);
    expect(outcome(sh.run("curl --bogus http://localhost/"))).toEqual(["", "curl: option --bogus: is unknown\ncurl: try 'curl --help' or 'curl --manual' for more information\n", 2]);
    expect(outcome(createShell({ machine: "laptop" }).run("curl http://localhost:3000/"))).toEqual(["", "curl: (7) Failed to connect to localhost port 3000 after 0 ms: Couldn't connect to server\n", 7]);
  });
});

describe("curl -w after the final review", () => {
  it("still writes -w out when the request fails or -f trips, as curl does", () => {
    const sh = createShell();
    expect(outcome(sh.run("curl -sf -o /dev/null -w '%{http_code}\\n' http://localhost/v1/products/999"))).toEqual(["404\n", "", 22]);
    sh.run("sudo systemctl stop shop-api");
    expect(outcome(sh.run("curl -s -o /dev/null -w '%{http_code}\\n' http://localhost:3000/v1/products"))).toEqual(["000\n", "", 7]);
  });
});
