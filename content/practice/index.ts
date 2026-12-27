import type { Question } from "@tintelix/schema";
import { apiGatewayQuestions } from "./system-design/api-gateway";
import { availabilityQuestions } from "./system-design/availability";
import { bloomFiltersQuestions } from "./system-design/bloom-filters";
import { cachingQuestions } from "./system-design/caching";
import { capTheoremQuestions } from "./system-design/cap-theorem";
import { cdnQuestions } from "./system-design/cdn";
import { consistencyModelsQuestions } from "./system-design/consistency-models";
import { consistentHashingQuestions } from "./system-design/consistent-hashing";
import { distributedTransactionsQuestions } from "./system-design/distributed-transactions";
import { estimationQuestions } from "./system-design/estimation";
import { fanOutQuestions } from "./system-design/fan-out";
import { healthChecksQuestions } from "./system-design/health-checks";
import { idempotencyQuestions } from "./system-design/idempotency";
import { indexingQuestions } from "./system-design/indexing";
import { latencyPercentilesQuestions } from "./system-design/latency-percentiles";
import { leaderElectionQuestions } from "./system-design/leader-election";
import { loadBalancingQuestions } from "./system-design/load-balancing";
import { messageQueuesQuestions } from "./system-design/message-queues";
import { monolithVsMicroservicesQuestions } from "./system-design/monolith-vs-microservices";
import { multiRegionQuestions } from "./system-design/multi-region";
import { objectStorageQuestions } from "./system-design/object-storage";
import { proxiesQuestions } from "./system-design/proxies";
import { queueingQuestions } from "./system-design/queueing";
import { rateLimitingQuestions } from "./system-design/rate-limiting";
import { replicationQuestions } from "./system-design/replication";
import { retriesAndCircuitBreakersQuestions } from "./system-design/retries-and-circuit-breakers";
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
  // Module 5, Consistency
  ...capTheoremQuestions,
  ...consistencyModelsQuestions,
  ...distributedTransactionsQuestions,
  // Module 6, Messaging and reliability
  ...messageQueuesQuestions,
  ...idempotencyQuestions,
  ...rateLimitingQuestions,
  ...fanOutQuestions,
  // Module 7, Services
  ...apiGatewayQuestions,
  ...monolithVsMicroservicesQuestions,
  // Module 8, Staying up
  ...retriesAndCircuitBreakersQuestions,
  ...leaderElectionQuestions,
  ...multiRegionQuestions,
];
