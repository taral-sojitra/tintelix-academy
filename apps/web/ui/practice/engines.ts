import type { SqlClient } from "../sql/client";
import type { TaskCardContent } from "./data";

/** The engines a review session runs task cards on: built on first use, all stopped together. */
export interface Engines {
  sql(content: TaskCardContent): SqlClient;
  dispose(): void;
}

/**
 * The SQL client for a card's lesson, with that lesson's setup and transaction control, as its own page builds it.
 * Only one runs at a time: each is a whole Postgres in the browser, hundreds of megabytes, so a card from another
 * lesson stops the last one (and starts its own, which costs a few seconds). `dispose` stops it and leaves the
 * engines usable, so a remount starts afresh.
 */
export function makeEngines(makeSql: () => SqlClient): Engines {
  let current: { lessonId: string; client: SqlClient } | null = null;
  return {
    sql(content) {
      if (current?.lessonId === content.lessonId) return current.client;
      current?.client.dispose();
      const client = makeSql();
      client.setSetup(content.setup);
      client.setTransactions(content.transactions);
      current = { lessonId: content.lessonId, client };
      return client;
    },
    dispose() {
      current?.client.dispose();
      current = null;
    },
  };
}
