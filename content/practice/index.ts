import type { Question } from "@tintelix/schema";
import { availabilityQuestions } from "./system-design/availability";
import { bloomFiltersQuestions } from "./system-design/bloom-filters";
import { cachingQuestions } from "./system-design/caching";
import { cdnQuestions } from "./system-design/cdn";
import { consistentHashingQuestions } from "./system-design/consistent-hashing";
import { estimationQuestions } from "./system-design/estimation";
import { healthChecksQuestions } from "./system-design/health-checks";
import { indexingQuestions } from "./system-design/indexing";
import { latencyPercentilesQuestions } from "./system-design/latency-percentiles";
import { loadBalancingQuestions } from "./system-design/load-balancing";
import { objectStorageQuestions } from "./system-design/object-storage";
import { proxiesQuestions } from "./system-design/proxies";
import { queueingQuestions } from "./system-design/queueing";
import { replicationQuestions } from "./system-design/replication";
import { shardingQuestions } from "./system-design/sharding";
import { sqlVsNosqlQuestions } from "./system-design/sql-vs-nosql";
import { statelessServicesQuestions } from "./system-design/stateless-services";
import { verticalHorizontalScalingQuestions } from "./system-design/vertical-horizontal-scaling";

export { learnCards } from "./learn";

/** Every Practice question, in lesson order. */
export const practiceQuestions: Question[] = [
  // Module 1, Measuring systems
  ...latencyPercentilesQuestions,
  ...queueingQuestions,
  ...availabilityQuestions,
  ...estimationQuestions,
  // Module 2, Scaling out
  ...verticalHorizontalScalingQuestions,
  ...loadBalancingQuestions,
  ...proxiesQuestions,
  ...healthChecksQuestions,
  ...statelessServicesQuestions,
  // Module 3, Speed
  ...cachingQuestions,
  ...cdnQuestions,
  // Module 4, Data storage
  ...sqlVsNosqlQuestions,
  ...indexingQuestions,
  ...replicationQuestions,
  ...shardingQuestions,
  ...consistentHashingQuestions,
  ...bloomFiltersQuestions,
  ...objectStorageQuestions,
];
