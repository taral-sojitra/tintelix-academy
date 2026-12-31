# Design Lab, PR 4: free building and share links

Taral approved this on 31 December 2026 by replying "next" to the proposal. It builds on the earlier Design Lab specs: `2026-12-30-design-lab-design.md`, `2026-12-31-design-lab-2-design.md` and `2026-12-31-design-lab-3-design.md`.

## Intent

The challenges teach one idea each, under fixed traffic. Free building is where a learner tries their own ideas instead:
- every part, on the same canvas and model;
- traffic they set themselves;
- numbers that react as they build.

A share link carries a design and its traffic to someone else with nothing stored on a server. This is the last Design Lab PR.

## Goals

1. A **Free build** page at `/lab/build`. It offers every part and a traffic panel. The model re-runs after every change, with no Run button.
2. **Results as measurements:** served, p99, machines, the busiest or overloaded part, and the email, flood and fallback lines. There are no goals and nothing to pass.
3. **Saved in the browser,** like a challenge. **Start over** goes back to the starting design and traffic.
4. **Copy link:** a link that holds the design and traffic in a short text code after the `#`.
5. **Opening a link** shows that design. It asks first if it would replace a different design of the learner's.
6. **"Try it in free build"** in each challenge's Passed panel. It carries the learner's design and the challenge's traffic.
7. A **Free build card** at the top of the Lab page.

## Non-goals

- Goals, "one machine down" or "fresh reads" checks in free build.
- Sharing a challenge attempt directly.
- Traffic that changes over time.
- More than one saved free design.
- Short links stored on a server.

## Anti-goals

- The anti-goals of the earlier PRs still hold: no number the model doesn't back, and no lessons in the Lab's code.
- A link that crashes the page, or quietly loses the learner's own design.
- Work so heavy it makes dragging a box stutter.

## Approaches considered

- **What the link holds.**
  - *A short text code (picked).* It gives short, readable links, and it's checked by the same rules as saved designs.
  - *The saved design as encoded data.* Rejected: about 1,000 characters.
  - *Short links stored on a server.* Rejected: the site has no server or database.
- **When the numbers update.**
  - *After every change (picked).* The first Lab design promised "numbers that react".
  - *A Run button.* Rejected: it's how challenges work, and free building is for trying things.
- **What a link opens.**
  - *Free build itself, asking before it replaces a different design (picked).*
  - *A read-only viewer with an "Open in free build" button.* Rejected: one more page and one more step.

## The page

The heading is "Free build", with the lead line: "Every part, your own traffic, and numbers that change as you build. Copy a link to share what you made."

Top to bottom, as on a challenge page:

1. **Traffic panel.**
2. **Palette, then canvas.** The palette offers every part: load balancer, API gateway, app server, cache, database, message queue, workers. Shards are offered.
3. **Actions:** "Start over" and "Copy link".
4. **Part panel.** It shows the rate limit on gateways. It shows the breaker on app servers when the partner is on.
5. **Results.**
6. **"How the numbers work".** It explains every part, plus the paragraphs for each extra that's on.

The Users box says the total a second, as in challenges.

### Traffic panel

Each setting is a slider whose label shows its value, with `aria-valuetext` such as "2,500 a second".

| Setting | Values | Start |
|---|---|---|
| Reads a second | 100, 200, 300, 500, 750, 1,000, 1,500, 2,000, 2,500, 3,000, 4,000, 5,000, 6,000, 8,000, 10,000, 15,000, 20,000, 30,000, 50,000 | 2,000 |
| Writes a second | 0, 10, 50, 100, 200, 300, 400, 500, 750, 1,000, 1,500, 2,000, 3,000, 5,000, 10,000, 20,000 | 200 |
| Cache hit rate | 0% to 100% in steps of 5% | 80% |

- Three extras, each a switch with one slider that shows only while it's on:
  - "Every write sends an email": 5, 10, 20, 40, 80, 100, 200 ms. Starts at 40 ms.
  - "One client floods it": 1,000, 2,000, 5,000, 10,000, 20,000, 50,000 a second. Starts at 20,000.
  - "Writes call a payment partner": 50, 100, 200, 500, 1,000, 2,000, 5,000 ms. Starts at 2,000 ms.
- A value from a link or a challenge that isn't in a list joins that slider's list, so it can be shown and kept.
- Turning the partner on puts it at its slot and links the app servers to it, if they're on the canvas.
- Turning the partner off takes it and its links away, and turns off the breaker.

### Starting point

- Design: Users → App server ×1 → Database ×1, at their slots.
- Traffic: 2,000 reads, 200 writes, 80% hit rate, no extras.

### Results

They use the challenge results with the marks taken away:

- "Serves 2,200 of 2,200 a second". With a flood it says "normal requests". With a partner it reads "Answers …", plus "(500 with the fallback)" when the breaker answers some.
- "p99: 27 ms", or "p99: climbs without end".
- With emails on, one of:
  - "Every email is sent (200 a second)";
  - "Workers fall behind: 125% busy, so the queue grows without end";
  - "Not every email is sent: some orders fail".
- "9 machines".
- The flood line, the overload or busiest line and the hints, exactly as in challenges.
- A design that can't run shows why, as in challenges.

Screen readers hear one short polite line after the changes settle (half a second): "Serves 2,200 of 2,200 a second, p99 27 ms, 3 machines". The full results aren't re-announced on every change.

### Dots

The dots run without stopping while motion is allowed: the same routes, restarting when the design changes. With reduced motion there are no dots.

### Saving

- One free save holds the design and the traffic. It's written at once, and once when a drag is let go.
- It uses the same keep-on-leave copy in localStorage as challenges.
- A save that doesn't fit is repaired by the same rules, with every part allowed, shards allowed, and the partner kept exactly when the partner extra is on. If it can't be repaired, you get the starting point.

## Share links

`/lab/build#v1~<traffic>~<parts>~<links>`, for example:

`/lab/build#v1~r2500w500h0e40~u.24.174_l1.230.300_a3.436.174_d1.680.278_q1.680.174_w3.905.174~ul.la.ad.aq.qw`

- **Traffic:**
  - `r` reads, `w` writes, `h` hit rate as a whole percent;
  - then, if on: `e` email ms, `f` flood a second, `p` partner ms.
- **Parts,** joined by `_`. Each part is its code, then its machines, then `s` and a shard count, then `L` if the limit is on and `B` if the breaker is on, then `.x.y` as whole canvas units.
  - Users and the partner have no machines.
  - The codes are: `u` Users, `l` load balancer, `g` API gateway, `a` app server, `c` cache, `d` database, `q` message queue, `w` workers, `p` payment partner.
- **Links:** two codes each, joined by `.`.
- **Reading a link:**
  - Anything that doesn't match the format gives "can't be read".
  - A link that does match goes through the save repair rules. Numbers are clamped into the traffic panel's ranges: reads 1–100,000, writes 0–50,000, email 1–1,000 ms, flood 1–100,000, partner 1–10,000 ms.
- **Writing a link** rounds positions to whole units. Reading what was written gives back the same design and traffic.

### Copy link

- The button writes the full address to the clipboard and says "Link copied" for a few seconds.
- If the clipboard refuses, a read-only box shows the address, selected, with "Copy this link".

### Opening a link

The page waits for the learner's own save before deciding.

1. **The link can't be read:** a notice says "This link's design couldn't be read, so here's your own." The learner's own design shows.
2. **No free save, or the same design and traffic as the link:** the shared one shows and becomes the save.
3. **Otherwise** the page asks: "Open the shared design? It replaces the one on your canvas." There are two buttons, "Open it" and "Keep mine", and focus moves to "Open it".

After any of these, the `#…` is taken off the address, so a reload doesn't ask again. A link pasted into an open free build page (the hash changes) goes through the same steps.

### Try it in free build

- The challenge's Passed panel gains a "Try it in free build" link.
- It opens `/lab/build#…` with the learner's current design and the challenge's traffic, so it goes through the same steps.

## The Lab page

- A card above the challenges reads "Free build — Every part, your own traffic, numbers that change as you build." It links to `/lab/build`.
- The page's lead line stays.

## Constraints

- The earlier PRs' constraints hold:
  - 390 px wide and keyboard use;
  - Lab code imports `@tintelix/content/lab` only;
  - Home stays under 16 KB gzipped.
- Re-running the model ignores box positions, so dragging a box doesn't re-run it.

## Left to the builder

- How the traffic panel is laid out.
- The exact styling of the card.
- How "How the numbers work" is shared between the challenge and free pages.
