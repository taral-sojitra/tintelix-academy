import type { Lesson } from "@tintelix/schema";

export const dbPerServiceCheatsheet: Lesson["cheatsheet"] = [
  {
    heading: "The rule",
    text: ["Each service owns its tables; no other service reads or writes them. A shared table is an unwritten contract: in the example, one column rename left {failedShipments} orders stuck over {fixMin} minutes. Private tables can be a schema per service on one server."],
  },
  {
    heading: "Reading another service's data",
    text: ["Ask the owner's API: always current, but it only works while the owner is up. Or keep a copy updated by the owner's events: it works when the owner is down, but lags ({eventLagMs} in the example)."],
  },
  {
    heading: "Across services",
    text: ["Queries: API composition, asking services at once and merging ({composeMs} against {joinMs} for one join), or a read model fed by events (CQRS). Writes: a saga with compensating steps, not a transaction."],
  },
];
