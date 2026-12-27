import type { Question } from "@tintelix/schema";
import { apiGatewayQuestions } from "./system-design/api-gateway";
import { availabilityQuestions } from "./system-design/availability";
import { bloomFiltersQuestions } from "./system-design/bloom-filters";
import { cachingQuestions } from "./system-design/caching";
import { capTheoremQuestions } from "./system-design/cap-theorem";
import { cdnQuestions } from "./system-design/cdn";
import { chatAppQuestions } from "./system-design/chat-app";
import { consistencyModelsQuestions } from "./system-design/consistency-models";
import { consistentHashingQuestions } from "./system-design/consistent-hashing";
import { designMethodQuestions } from "./system-design/design-method";
import { distributedRateLimiterQuestions } from "./system-design/distributed-rate-limiter";
import { distributedTransactionsQuestions } from "./system-design/distributed-transactions";
import { estimationQuestions } from "./system-design/estimation";
import { fanOutQuestions } from "./system-design/fan-out";
import { healthChecksQuestions } from "./system-design/health-checks";
import { idempotencyQuestions } from "./system-design/idempotency";
import { indexingQuestions } from "./system-design/indexing";
import { keyValueStoreQuestions } from "./system-design/key-value-store";
import { latencyPercentilesQuestions } from "./system-design/latency-percentiles";
import { leaderElectionQuestions } from "./system-design/leader-election";
import { loadBalancingQuestions } from "./system-design/load-balancing";
import { mapsNavigationQuestions } from "./system-design/maps-navigation";
import { messageQueuesQuestions } from "./system-design/message-queues";
import { monolithVsMicroservicesQuestions } from "./system-design/monolith-vs-microservices";
import { multiRegionQuestions } from "./system-design/multi-region";
import { nearbyFriendsQuestions } from "./system-design/nearby-friends";
import { notificationServiceQuestions } from "./system-design/notification-service";
import { objectStorageQuestions } from "./system-design/object-storage";
import { photoFeedQuestions } from "./system-design/photo-feed";
import { proxiesQuestions } from "./system-design/proxies";
import { proximityServiceQuestions } from "./system-design/proximity-service";
import { queueingQuestions } from "./system-design/queueing";
import { rateLimitingQuestions } from "./system-design/rate-limiting";
import { replicationQuestions } from "./system-design/replication";
import { retriesAndCircuitBreakersQuestions } from "./system-design/retries-and-circuit-breakers";
import { rideHailingQuestions } from "./system-design/ride-hailing";
import { searchAutocompleteQuestions } from "./system-design/search-autocomplete";
import { searchEngineQuestions } from "./system-design/search-engine";
import { shardingQuestions } from "./system-design/sharding";
import { sqlVsNosqlQuestions } from "./system-design/sql-vs-nosql";
import { statelessServicesQuestions } from "./system-design/stateless-services";
import { uniqueIdsQuestions } from "./system-design/unique-ids";
import { urlShortenerQuestions } from "./system-design/url-shortener";
import { verticalHorizontalScalingQuestions } from "./system-design/vertical-horizontal-scaling";
import { webCrawlerQuestions } from "./system-design/web-crawler";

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
  // Module 9, Case studies: the method and the classics
  ...designMethodQuestions,
  ...urlShortenerQuestions,
  ...uniqueIdsQuestions,
  ...keyValueStoreQuestions,
  ...distributedRateLimiterQuestions,
  ...webCrawlerQuestions,
  ...searchEngineQuestions,
  ...searchAutocompleteQuestions,
  // Module 10, Case studies: social and real time
  ...notificationServiceQuestions,
  ...photoFeedQuestions,
  ...chatAppQuestions,
  ...proximityServiceQuestions,
  ...nearbyFriendsQuestions,
  ...rideHailingQuestions,
  ...mapsNavigationQuestions,
];
