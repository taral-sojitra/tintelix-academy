/**
 * The lesson predictions that become Practice cards, as "<lesson id>/<step id>" (spec §Rules). A prediction is listed
 * when its step's title, explanation, code and question are enough to answer it; one that needs the lesson's data
 * panels, a scene or an earlier step stays out.
 */
export const learnCards: string[] = [
  // SQL
  "sql-app-and-database/foreign-key",
  "sql-select/work-out",
  "sql-null/not-mumbai",
  "sql-order-by/tiebreak",
  "sql-case-when/first-wins",
  "sql-dates/between",
  "sql-query-order/sort-or-cut",
  "sql-other-joins/full",
  "sql-correlated-exists/not-exists",
  "sql-running-totals/moving",
  "sql-lag-lead/gap",
  "sql-upsert/how-many",
  "sql-create-table/float-money",
  "sql-alter-table/with-default",
  "sql-sql-injection/parameter",
  "sql-n-plus-one/a-page-of-ten",
  "sql-choosing-keys/uuid-size",
  // APIs
  "api-request-and-response/create-then-read",
  "api-http-methods/delete-removes",
  "api-status-codes/who-are-you",
  "api-headers/not-modified",
  "api-json/missing-quote",
  "api-rest/no-memory",
  "api-pagination/offset-repeats",
  "api-openapi/query-operation",
  "api-api-keys/counted",
  "api-oauth-jwt/tampered",
  "api-cors/not-allowed",
  "api-idempotency/double-charge",
  "api-graphql/n-plus-one",
  "api-grpc/zero-values",
  // Linux
  "linux-ls-cd-pwd/up-one",
  "linux-mkdir-touch/missing-parents",
  "linux-cp-mv-rm/folder-copy",
  "linux-reading-files/last-errors",
  "linux-chmod/folder-750",
  "linux-chown/who-writes",
  "linux-find/rounding",
  "linux-pipes/errors",
  "linux-processes/whose-parent",
  "linux-environment/not-exported",
  "linux-bash-scripting/set-e",
  "linux-ssh/remote-command",
];
