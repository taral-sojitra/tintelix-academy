import type { Question } from "@tintelix/schema";
import { availabilityQuestions } from "./system-design/availability";
import { estimationQuestions } from "./system-design/estimation";
import { healthChecksQuestions } from "./system-design/health-checks";
import { latencyPercentilesQuestions } from "./system-design/latency-percentiles";
import { loadBalancingQuestions } from "./system-design/load-balancing";
import { proxiesQuestions } from "./system-design/proxies";
import { queueingQuestions } from "./system-design/queueing";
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
];
