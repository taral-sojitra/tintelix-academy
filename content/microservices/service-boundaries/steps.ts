import type { Step } from "@tintelix/schema";

const BY_CAPABILITY = ["orders", "payments", "stock", "shipping"];
const BY_LAYER = ["ui", "logic", "data"];

export const boundariesSteps: Step[] = [
  {
    id: "by-layer",
    tag: "problem",
    title: "Cut by layer, change everything",
    short: "By layer",
    text: [
      "The shop is splitting into services, and the first idea is to cut where the code is already layered: a **Storefront** service for pages, a **Business logic** service for rules, a **Data access** service for queries.",
      "Then the team adds gift wrapping. It needs a checkbox on the page, a price rule and a new column, so it touches all **{layerServices}** services: three deploys, three teams agreeing on a date. This week's **{changesPerWeek}** changes are all like that: **{layerDeploys}** deploys. A checkout with {cartItems} in the cart also makes **{layerCalls}** network calls, because the rules still ask the data layer for every price and every stock count, the way they did when it was a function call; now each one crosses the network.",
    ],
    note: { kind: "watch", text: "Code that changes together belongs in one service. Cutting it apart only adds network hops between the pieces." },
    controls: ["cartItems"],
    sim: { mode: "steady", speed: 1 },
    model: { mode: 0 },
    live: "LIVE · split by layer",
  },
  {
    id: "by-capability",
    tag: "technique",
    title: "Cut along what the business does",
    short: "By capability",
    text: [
      "Cut the other way: one service for each thing the business does. **Orders** takes the cart and the checkout, **Payments** charges and refunds, **Stock** counts what's on the shelves, **Shipping** gets parcels out. Each owns its rules, its data and its pages' calls, end to end.",
      "Gift wrapping now lives in Orders alone. Most changes stay inside one service: **{capServices}** services a change on average, **{capDeploys}** deploys this week, and only **{capCoordinated}** changes need two teams. A checkout makes **{capCalls}** calls: Orders asks Stock once for the whole cart, and Payments once.",
    ],
    note: { kind: "idea", text: "A business capability is something the shop does that has its own people, its own words and its own rules." },
    changed: [
      { kind: "add", label: "Services", value: "Orders, Payments, Stock, Shipping" },
      { kind: "del", label: "Services", value: "Storefront, Business logic, Data access" },
    ],
    scene: { add: BY_CAPABILITY, remove: BY_LAYER },
    sim: { mode: "steady", speed: 1 },
    model: { mode: 1 },
    live: "LIVE · split by capability",
  },
  {
    id: "contexts",
    tag: "technique",
    title: "One word, four meanings",
    short: "Bounded contexts",
    text: [
      "Ask four teams what a **Product** is. Catalog, the team behind the product pages, says a name, photos and a description. Stock says a SKU and a count. Shipping says a weight and a size. Orders says a price and a GST rate. Payments never needs a product at all: it charges the total Orders works out. One shared Product class holds all **{sharedFields}** fields, and **{contexts}** teams edit it.",
      "Domain-driven design calls each of these a **bounded context**: a boundary inside which a word, and the model behind it, keeps one meaning. Inside one, a Product needs at most **{contextFields}** fields. Draw service lines around contexts and each team keeps its own model; they share only an id, such as the SKU. Catalog is a service too, serving the product pages; it plays no part in checkout, so it isn't drawn here.",
    ],
    note: { kind: "tip", text: "Listen for one word that means different things in different meetings. That's usually where a line goes." },
    scene: { focus: ["product"] },
    sim: { mode: "steady", speed: 1 },
    model: { mode: 2 },
    live: "LIVE · bounded contexts",
  },
  {
    id: "wrong-lines",
    tag: "problem",
    title: "Lines in the wrong place",
    short: "Wrong lines",
    text: [
      "Lines drawn by capability can still be wrong. Say discounts got split: the rules live in Orders, the money in Payments. Now **{crossPct}** of changes cross a line: **{capCoordinated}** of this week's {changesPerWeek} {capCoordinated:needs|need} two teams, and there are **{capDeploys}** deploys. Checkouts that touch a split rule call Payments too.",
      "Services that must change and ship together are a **distributed monolith**: all the cost of network calls and none of the freedom. It's worse than the monolith it replaced.",
    ],
    note: { kind: "turn", text: "Drag the share up to 80%: the week starts to look like the split by layer." },
    controls: ["crossPct"],
    sim: { mode: "steady", speed: 1 },
    model: { mode: 3, crossPct: 50 },
    live: "LIVE · wrong lines",
  },
  {
    id: "fix-lines",
    tag: "solution",
    title: "Move the code, not the meetings",
    short: "Fixing the lines",
    text: [
      "When two services keep changing together, move the code so one of them owns the whole rule (here, discounts move into Orders), or merge the two back into one. Back to **{crossPct}** crossing: **{capDeploys}** deploys and **{capCoordinated}** shared changes a week.",
      "Many teams start with a modular monolith: one deploy, but modules with these same lines and no reaching into each other's code. A module is split out once its line has held for a while.",
    ],
    note: { kind: "next", text: "Next: each service also needs its own data. A shared table ties services back together." },
    sim: { mode: "steady", speed: 1 },
    model: { mode: 1, crossPct: 10 },
    live: "LIVE · fixing the lines",
  },
  {
    id: "recap",
    tag: "recap",
    title: "Where to draw the lines",
    short: "Recap",
    text: [
      "Split by what the business does, not by technical layer. Find the lines in the words: a bounded context is the boundary inside which a word keeps one meaning. Good lines keep most changes inside one service; when two services keep changing together, move the code or merge them.",
    ],
    sim: { mode: "steady", speed: 1 },
    model: { mode: 1 },
    live: "RECAP",
  },
];
