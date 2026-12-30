import type { Question } from "@tintelix/schema";
import { apiGatewayQuestions } from "./system-design/api-gateway";
import { availabilityQuestions } from "./system-design/availability";
import { bloomFiltersQuestions } from "./system-design/bloom-filters";
import { cachingQuestions } from "./system-design/caching";
import { capTheoremQuestions } from "./system-design/cap-theorem";
import { cdnQuestions } from "./system-design/cdn";
import { chatAppQuestions } from "./system-design/chat-app";
import { clickAggregationQuestions } from "./system-design/click-aggregation";
import { consistencyModelsQuestions } from "./system-design/consistency-models";
import { consistentHashingQuestions } from "./system-design/consistent-hashing";
import { designMethodQuestions } from "./system-design/design-method";
import { digitalWalletQuestions } from "./system-design/digital-wallet";
import { distributedRateLimiterQuestions } from "./system-design/distributed-rate-limiter";
import { distributedTransactionsQuestions } from "./system-design/distributed-transactions";
import { emailServiceQuestions } from "./system-design/email-service";
import { estimationQuestions } from "./system-design/estimation";
import { fanOutQuestions } from "./system-design/fan-out";
import { fileSyncQuestions } from "./system-design/file-sync";
import { healthChecksQuestions } from "./system-design/health-checks";
import { hotelBookingQuestions } from "./system-design/hotel-booking";
import { idempotencyQuestions } from "./system-design/idempotency";
import { indexingQuestions } from "./system-design/indexing";
import { keyValueStoreQuestions } from "./system-design/key-value-store";
import { latencyPercentilesQuestions } from "./system-design/latency-percentiles";
import { leaderElectionQuestions } from "./system-design/leader-election";
import { leaderboardQuestions } from "./system-design/leaderboard";
import { loadBalancingQuestions } from "./system-design/load-balancing";
import { mapsNavigationQuestions } from "./system-design/maps-navigation";
import { messageQueueDesignQuestions } from "./system-design/message-queue-design";
import { messageQueuesQuestions } from "./system-design/message-queues";
import { metricsAlertingQuestions } from "./system-design/metrics-alerting";
import { monolithVsMicroservicesQuestions } from "./system-design/monolith-vs-microservices";
import { multiRegionQuestions } from "./system-design/multi-region";
import { nearbyFriendsQuestions } from "./system-design/nearby-friends";
import { notificationServiceQuestions } from "./system-design/notification-service";
import { objectStorageQuestions } from "./system-design/object-storage";
import { objectStoreInternalsQuestions } from "./system-design/object-store-internals";
import { ordersInventoryQuestions } from "./system-design/orders-inventory";
import { paymentSystemQuestions } from "./system-design/payment-system";
import { photoFeedQuestions } from "./system-design/photo-feed";
import { proxiesQuestions } from "./system-design/proxies";
import { proximityServiceQuestions } from "./system-design/proximity-service";
import { queueingQuestions } from "./system-design/queueing";
import { ragServingQuestions } from "./system-design/rag-serving";
import { rateLimitingQuestions } from "./system-design/rate-limiting";
import { replicationQuestions } from "./system-design/replication";
import { retriesAndCircuitBreakersQuestions } from "./system-design/retries-and-circuit-breakers";
import { rideHailingQuestions } from "./system-design/ride-hailing";
import { searchAutocompleteQuestions } from "./system-design/search-autocomplete";
import { searchEngineQuestions } from "./system-design/search-engine";
import { shardingQuestions } from "./system-design/sharding";
import { sqlVsNosqlQuestions } from "./system-design/sql-vs-nosql";
import { statelessServicesQuestions } from "./system-design/stateless-services";
import { stockExchangeQuestions } from "./system-design/stock-exchange";
import { uniqueIdsQuestions } from "./system-design/unique-ids";
import { urlShortenerQuestions } from "./system-design/url-shortener";
import { verticalHorizontalScalingQuestions } from "./system-design/vertical-horizontal-scaling";
import { videoStreamingQuestions } from "./system-design/video-streaming";
import { webCrawlerQuestions } from "./system-design/web-crawler";
import { arpQuestions } from "./networks/arp";
import { dhcpQuestions } from "./networks/dhcp";
import { ipAddressingQuestions } from "./networks/ip-addressing";
import { osiModelQuestions } from "./networks/osi-model";
import { subnettingQuestions } from "./networks/subnetting";
import { tcpIpModelQuestions } from "./networks/tcp-ip-model";
import { dnsQuestions } from "./networks/dns";
import { handshakeQuestions } from "./networks/handshake";
import { httpQuestions } from "./networks/http";
import { portsSocketsQuestions } from "./networks/ports-sockets";
import { tcpVsUdpQuestions } from "./networks/tcp-vs-udp";
import { tlsQuestions } from "./networks/tls";
import { apiKeysQuestions } from "./apis/api-keys";
import { oauthJwtQuestions } from "./apis/oauth-jwt";
import { corsQuestions } from "./apis/cors";
import { apiRateLimitingQuestions } from "./apis/rate-limiting";
import { apiIdempotencyQuestions } from "./apis/idempotency";
import { graphqlQuestions } from "./apis/graphql";
import { grpcQuestions } from "./apis/grpc";
import { webhooksQuestions } from "./apis/webhooks";
import { fileSystemQuestions } from "./linux/file-system";
import { lsCdPwdQuestions } from "./linux/ls-cd-pwd";
import { mkdirTouchQuestions } from "./linux/mkdir-touch";
import { cpMvRmQuestions } from "./linux/cp-mv-rm";
import { readingFilesQuestions } from "./linux/reading-files";
import { usersGroupsQuestions } from "./linux/users-groups";
import { chmodQuestions } from "./linux/chmod";
import { chownQuestions } from "./linux/chown";
import { grepQuestions } from "./linux/grep";
import { findQuestions } from "./linux/find";
import { pipesQuestions } from "./linux/pipes";
import { processesQuestions } from "./linux/processes";
import { signalsQuestions } from "./linux/signals";
import { systemdQuestions } from "./linux/systemd";
import { cronQuestions } from "./linux/cron";
import { environmentQuestions } from "./linux/environment";
import { bashScriptingQuestions } from "./linux/bash-scripting";
import { packagesQuestions } from "./linux/packages";
import { sshQuestions } from "./linux/ssh";
import { networkToolsQuestions } from "./linux/network-tools";
import { restQuestions } from "./apis/rest";
import { endpointsQuestions } from "./apis/endpoints";
import { parametersQuestions } from "./apis/parameters";
import { paginationQuestions } from "./apis/pagination";
import { versioningQuestions } from "./apis/versioning";
import { openapiQuestions } from "./apis/openapi";
import { whatIsAnApiQuestions } from "./apis/what-is-an-api";
import { requestAndResponseQuestions } from "./apis/request-and-response";
import { httpMethodsQuestions } from "./apis/http-methods";
import { statusCodesQuestions } from "./apis/status-codes";
import { headersQuestions } from "./apis/headers";
import { jsonQuestions } from "./apis/json";
import { dockerQuestions } from "./microservices/docker";
import { kubernetesQuestions } from "./microservices/kubernetes";
import { serviceMeshQuestions } from "./microservices/service-mesh";
import { loggingMonitoringQuestions } from "./microservices/logging-monitoring";
import { distributedTracingQuestions } from "./microservices/distributed-tracing";
import { kafkaRabbitmqQuestions } from "./microservices/kafka-rabbitmq";
import { eventDrivenQuestions } from "./microservices/event-driven";
import { sagaQuestions } from "./microservices/saga";
import { cqrsQuestions } from "./microservices/cqrs";
import { eventSourcingQuestions } from "./microservices/event-sourcing";
import { databasePerServiceQuestions } from "./microservices/database-per-service";
import { restVsGrpcQuestions } from "./microservices/rest-vs-grpc";
import { serviceBoundariesQuestions } from "./microservices/service-boundaries";
import { serviceDiscoveryQuestions } from "./microservices/service-discovery";
import { syncVsAsyncQuestions } from "./microservices/sync-vs-async";
import { bandwidthQuestions } from "./networks/bandwidth";
import { firewallsQuestions } from "./networks/firewalls";
import { latencyQuestions } from "./networks/latency";
import { natQuestions } from "./networks/nat";
import { proxiesVpnsQuestions } from "./networks/proxies-vpns";
import { routingQuestions } from "./networks/routing";
import { switchesRoutersQuestions } from "./networks/switches-routers";
import { appAndDatabaseQuestions } from "./sql/app-and-database";
import { selectQuestions } from "./sql/select";
import { whereQuestions } from "./sql/where";
import { nullQuestions } from "./sql/null";
import { orderByQuestions } from "./sql/order-by";
import { distinctQuestions } from "./sql/distinct";
import { limitOffsetQuestions } from "./sql/limit-offset";
import { aggregatesQuestions } from "./sql/aggregates";
import { groupByQuestions } from "./sql/group-by";
import { havingQuestions } from "./sql/having";
import { caseWhenQuestions } from "./sql/case-when";
import { datesQuestions } from "./sql/dates";
import { queryOrderQuestions } from "./sql/query-order";
import { innerJoinQuestions } from "./sql/inner-join";
import { leftJoinQuestions } from "./sql/left-join";
import { leftJoinWhereQuestions } from "./sql/left-join-where";
import { otherJoinsQuestions } from "./sql/other-joins";
import { rowExplosionQuestions } from "./sql/row-explosion";
import { subqueriesQuestions } from "./sql/subqueries";
import { correlatedExistsQuestions } from "./sql/correlated-exists";
import { cteQuestions } from "./sql/cte";
import { recursiveCteQuestions } from "./sql/recursive-cte";
import { setOperationsQuestions } from "./sql/set-operations";
import { windowBasicsQuestions } from "./sql/window-basics";
import { rowNumberQuestions } from "./sql/row-number";
import { rankQuestions } from "./sql/rank";
import { runningTotalsQuestions } from "./sql/running-totals";
import { lagLeadQuestions } from "./sql/lag-lead";
import { insertQuestions } from "./sql/insert";
import { updateQuestions } from "./sql/update";
import { deleteQuestions } from "./sql/delete";
import { upsertQuestions } from "./sql/upsert";
import { transactionsQuestions } from "./sql/transactions";
import { createTableQuestions } from "./sql/create-table";
import { constraintsQuestions } from "./sql/constraints";
import { foreignKeysQuestions } from "./sql/foreign-keys";
import { alterTableQuestions } from "./sql/alter-table";
import { dropTableQuestions } from "./sql/drop-table";
import { truncateQuestions } from "./sql/truncate";
import { createIndexQuestions } from "./sql/create-index";
import { queryPlanQuestions } from "./sql/query-plan";
import { compositeIndexQuestions } from "./sql/composite-index";
import { indexCostQuestions } from "./sql/index-cost";
import { sqlInjectionQuestions } from "./sql/sql-injection";
import { nPlusOneQuestions } from "./sql/n-plus-one";
import { twoUsersQuestions } from "./sql/two-users";
import { liveSchemaQuestions } from "./sql/live-schema";
import { normalizationQuestions } from "./sql/normalization";
import { manyToManyQuestions } from "./sql/many-to-many";
import { choosingKeysQuestions } from "./sql/choosing-keys";
import { viewsQuestions } from "./sql/views";
import { arraysBigOQuestions } from "./dsa/arrays-big-o";
import { hashingQuestions } from "./dsa/hashing";
import { howToSolveQuestions } from "./dsa/how-to-solve";
import { stringsQuestions } from "./dsa/strings";
import { binarySearchQuestions } from "./dsa/binary-search";
import { slidingWindowQuestions } from "./dsa/sliding-window";
import { twoPointersQuestions } from "./dsa/two-pointers";
import { backtrackingQuestions } from "./dsa/backtracking";
import { linkedListsQuestions } from "./dsa/linked-lists";
import { recursionQuestions } from "./dsa/recursion";
import { stacksQueuesQuestions } from "./dsa/stacks-queues";
import { binaryTreesQuestions } from "./dsa/binary-trees";
import { bstQuestions } from "./dsa/bst";
import { heapsQuestions } from "./dsa/heaps";
import { triesQuestions } from "./dsa/tries";
import { bfsDfsQuestions } from "./dsa/bfs-dfs";
import { dijkstraQuestions } from "./dsa/dijkstra";
import { topologicalSortQuestions } from "./dsa/topological-sort";
import { unionFindQuestions } from "./dsa/union-find";
import { dp1dQuestions } from "./dsa/dp-1d";
import { dpTablesQuestions } from "./dsa/dp-tables";
import { greedyIntervalsQuestions } from "./dsa/greedy-intervals";
import { spottingPatternsQuestions } from "./dsa/spotting-patterns";
import { wordLadderQuestions } from "./dsa/word-ladder";
import { bugQuestions } from "./dsa/bugs";
import { guidedQuestions } from "./dsa/guided";
import { patternQuestions } from "./dsa/patterns";

export { learnCards } from "./learn";
export { bugAlgos, bugQuestions } from "./dsa/bugs";
export { guidedQuestions } from "./dsa/guided";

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
  // Module 11, Case studies: media and files
  ...videoStreamingQuestions,
  ...fileSyncQuestions,
  ...objectStoreInternalsQuestions,
  ...emailServiceQuestions,
  // Module 12, Case studies: data pipelines
  ...messageQueueDesignQuestions,
  ...metricsAlertingQuestions,
  ...clickAggregationQuestions,
  ...leaderboardQuestions,
  ...ragServingQuestions,
  // Module 13, Case studies: money and orders
  ...hotelBookingQuestions,
  ...ordersInventoryQuestions,
  ...paymentSystemQuestions,
  ...digitalWalletQuestions,
  ...stockExchangeQuestions,
  // Networks, module 1: Models
  ...osiModelQuestions,
  ...tcpIpModelQuestions,
  // Networks, module 2: Addressing
  ...ipAddressingQuestions,
  ...subnettingQuestions,
  ...arpQuestions,
  ...dhcpQuestions,
  // Networks, module 3: Transport
  ...tcpVsUdpQuestions,
  ...handshakeQuestions,
  ...portsSocketsQuestions,
  // Networks, module 4: Application
  ...dnsQuestions,
  ...httpQuestions,
  ...tlsQuestions,
  // Networks, module 5: Moving packets (load balancing is shared with System Design)
  ...switchesRoutersQuestions,
  ...routingQuestions,
  ...natQuestions,
  ...firewallsQuestions,
  ...proxiesVpnsQuestions,
  // Networks, module 6: Performance
  ...latencyQuestions,
  ...bandwidthQuestions,
  // APIs, HTTP basics
  ...whatIsAnApiQuestions,
  ...requestAndResponseQuestions,
  ...httpMethodsQuestions,
  ...statusCodesQuestions,
  ...headersQuestions,
  ...jsonQuestions,
  // APIs, Designing REST APIs
  ...restQuestions,
  ...endpointsQuestions,
  ...parametersQuestions,
  ...paginationQuestions,
  ...versioningQuestions,
  ...openapiQuestions,
  // APIs, Security
  ...apiKeysQuestions,
  ...oauthJwtQuestions,
  ...corsQuestions,
  // APIs, Reliability
  ...apiRateLimitingQuestions,
  ...apiIdempotencyQuestions,
  // APIs, Beyond REST
  ...graphqlQuestions,
  ...grpcQuestions,
  ...webhooksQuestions,
  // Linux, Getting around
  ...fileSystemQuestions,
  ...lsCdPwdQuestions,
  ...mkdirTouchQuestions,
  ...cpMvRmQuestions,
  ...readingFilesQuestions,
  // Linux, Permissions and users
  ...usersGroupsQuestions,
  ...chmodQuestions,
  ...chownQuestions,
  // Linux, Finding and combining
  ...grepQuestions,
  ...findQuestions,
  ...pipesQuestions,
  // Linux, Processes
  ...processesQuestions,
  ...signalsQuestions,
  ...systemdQuestions,
  ...cronQuestions,
  // Linux, Shell environment
  ...environmentQuestions,
  ...bashScriptingQuestions,
  ...packagesQuestions,
  // Linux, Remote and network
  ...sshQuestions,
  ...networkToolsQuestions,
  // Microservices, Foundations (monolith vs microservices is shared with System Design)
  ...serviceBoundariesQuestions,
  ...databasePerServiceQuestions,
  // Microservices, Communication (API gateway and load balancing are shared)
  ...syncVsAsyncQuestions,
  ...restVsGrpcQuestions,
  ...serviceDiscoveryQuestions,
  // Microservices, Events
  ...kafkaRabbitmqQuestions,
  ...eventDrivenQuestions,
  ...sagaQuestions,
  ...cqrsQuestions,
  ...eventSourcingQuestions,
  // Microservices, Deploying
  ...dockerQuestions,
  ...kubernetesQuestions,
  ...serviceMeshQuestions,
  // Microservices, Observability
  ...loggingMonitoringQuestions,
  ...distributedTracingQuestions,
  // SQL, Reading rows
  ...appAndDatabaseQuestions,
  ...selectQuestions,
  ...whereQuestions,
  ...nullQuestions,
  ...orderByQuestions,
  ...distinctQuestions,
  ...limitOffsetQuestions,
  // SQL, Summarising
  ...aggregatesQuestions,
  ...groupByQuestions,
  ...havingQuestions,
  ...caseWhenQuestions,
  ...datesQuestions,
  ...queryOrderQuestions,
  // SQL, Combining tables
  ...innerJoinQuestions,
  ...leftJoinQuestions,
  ...leftJoinWhereQuestions,
  ...otherJoinsQuestions,
  ...rowExplosionQuestions,
  // SQL, Subqueries and sets
  ...subqueriesQuestions,
  ...correlatedExistsQuestions,
  ...cteQuestions,
  ...recursiveCteQuestions,
  ...setOperationsQuestions,
  // SQL, Window functions
  ...windowBasicsQuestions,
  ...rowNumberQuestions,
  ...rankQuestions,
  ...runningTotalsQuestions,
  ...lagLeadQuestions,
  // SQL, Changing data
  ...insertQuestions,
  ...updateQuestions,
  ...deleteQuestions,
  ...upsertQuestions,
  ...transactionsQuestions,
  // SQL, Defining tables
  ...createTableQuestions,
  ...constraintsQuestions,
  ...foreignKeysQuestions,
  ...alterTableQuestions,
  ...dropTableQuestions,
  ...truncateQuestions,
  // SQL, Indexes and performance
  ...createIndexQuestions,
  ...queryPlanQuestions,
  ...compositeIndexQuestions,
  ...indexCostQuestions,
  // SQL, Databases in real apps
  ...sqlInjectionQuestions,
  ...nPlusOneQuestions,
  ...twoUsersQuestions,
  ...liveSchemaQuestions,
  // SQL, Designing tables
  ...normalizationQuestions,
  ...manyToManyQuestions,
  ...choosingKeysQuestions,
  ...viewsQuestions,
  // DSA, Basics
  ...howToSolveQuestions,
  ...arraysBigOQuestions,
  ...stringsQuestions,
  ...hashingQuestions,
  // DSA, Array patterns
  ...twoPointersQuestions,
  ...slidingWindowQuestions,
  ...binarySearchQuestions,
  // DSA, Recursion
  ...recursionQuestions,
  ...backtrackingQuestions,
  // DSA, Lists, stacks and queues
  ...linkedListsQuestions,
  ...stacksQueuesQuestions,
  // DSA, Trees
  ...binaryTreesQuestions,
  ...bstQuestions,
  ...heapsQuestions,
  ...triesQuestions,
  // DSA, Graphs
  ...bfsDfsQuestions,
  ...topologicalSortQuestions,
  ...dijkstraQuestions,
  ...unionFindQuestions,
  // DSA, Optimisation
  ...dp1dQuestions,
  ...dpTablesQuestions,
  ...greedyIntervalsQuestions,
  // DSA, Solving new problems
  ...spottingPatternsQuestions,
  ...wordLadderQuestions,
  // DSA, Spot the pattern: statements for lessons 2–22, each card counted towards its pattern's lesson
  ...patternQuestions,
  // DSA, Find the bug: a lesson's own code with one line changed, for lessons 2–22
  ...bugQuestions,
  // DSA, Guided solve: each lesson's own problem through the six steps, for lessons 2–22
  ...guidedQuestions,
];
