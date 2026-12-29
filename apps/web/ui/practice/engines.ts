import type { SqlClient } from "../sql/client";
import type { TaskCardContent } from "./data";

/** The engines a review session runs task cards on: one per lesson, built on first use, all stopped together. */
export interface Engines {
  sql(content: TaskCardContent): SqlClient;
  dispose(): void;
}

/** One SQL client per lesson, with that lesson's setup and transaction control, as its own page builds it. */
export function makeEngines(makeSql: () => SqlClient): Engines {
  const sql = new Map<string, SqlClient>();
  return {
    sql(content) {
      let c = sql.get(content.lessonId);
      if (!c) {
        c = makeSql();
        c.setSetup(content.setup);
        c.setTransactions(content.transactions);
        sql.set(content.lessonId, c);
      }
      return c;
    },
    dispose() {
      for (const c of sql.values()) c.dispose();
      sql.clear();
    },
  };
}
