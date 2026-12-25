import type { Subject } from "@tintelix/schema";

/** A Microservices lesson's stub; builds-on names other Microservices lessons by slug, or another subject's lesson by its id after "x:". */
const l = (slug: string, topic: string, title: string, summary: string, buildsOn: string[] = []) => ({
  id: `ms-${slug}`,
  slug,
  topic,
  title,
  summary,
  buildsOn: buildsOn.map((b) => (b.startsWith("x:") ? b.slice(2) : `ms-${b}`)),
});

/** A System Design lesson listed here too; its page and progress stay in System Design. */
const shared = (slug: string, topic: string, title: string, summary: string) => ({ id: slug, slug, topic, title, summary, buildsOn: [], home: "system-design" as const });

/** The 19 Microservices lessons in six modules (HLD §Microservices). Four are System Design's own lessons. */
export const microservices: Subject = {
  id: "microservices",
  title: "Microservices",
  blurb: "Services that call each other, fail, retry and trace their way to an answer.",
  phase: 2,
  modules: [
    {
      title: "Foundations",
      lessons: [
        shared("monolith-vs-microservices", "Monolith vs microservices", "Split it, or keep it whole?", "Shared with System Design: one deploy for everything against many small ones, and what turning calls into network calls costs."),
        l("service-boundaries", "Service boundaries (DDD)", "Where to draw the lines", "Split the shop by layer and every change crosses every service; split it by what the business does and most changes stay in one box.", ["x:monolith-vs-microservices"]),
        l("database-per-service", "Database per service", "Hands off my tables", "A column rename in a shared database breaks another team's service; when each owns its data, they talk only through APIs and events.", ["service-boundaries", "x:sql-vs-nosql"]),
      ],
    },
    {
      title: "Communication",
      lessons: [
        l("sync-vs-async", "Sync vs async communication", "Wait for the reply, or move on?", "A checkout that waits on payment, stock and email stalls when one is slow; publishing an event lets email catch up later.", ["x:monolith-vs-microservices", "x:message-queues"]),
        l("rest-vs-grpc", "REST vs gRPC", "Which wire between services?", "The same call as JSON over HTTP/1.1 and as Protocol Buffers over HTTP/2: message size, deadlines, and one connection for many calls.", ["x:api-rest", "x:api-grpc"]),
        shared("api-gateway", "API gateway", "One front door", "Shared with System Design: one entry point that routes each request to its service and checks who is calling."),
        l("service-discovery", "Service discovery", "Where is Payments right now?", "Instances start and stop with new addresses; each registers itself, and callers look it up instead of hard-coding it.", ["x:health-checks"]),
        shared("load-balancing", "Load balancing", "Who gets the next request?", "Shared with System Design: spreading requests across a service's instances, and what each balancer can see."),
      ],
    },
    {
      title: "Events",
      lessons: [
        l("kafka-rabbitmq", "Kafka and RabbitMQ", "Delete when done, or keep the log?", "RabbitMQ routes a message to a queue and deletes it once acknowledged; Kafka appends it to a log each reader replays at its own offset.", ["x:message-queues"]),
        l("event-driven", "Event-driven architecture", "Say it once, let others react", "\"Order placed\" is published once; payments, stock and email react on their own, and a new service joins without changing Orders.", ["sync-vs-async", "kafka-rabbitmq"]),
        l("saga", "Saga pattern", "Undo it step by step", "Payment, stock and shipping in one order; when shipping fails, compensating steps refund and restock, run by an orchestrator or by events.", ["database-per-service", "event-driven", "x:distributed-transactions"]),
        l("cqrs", "CQRS", "One model to write, another to read", "Writes go to one model; read models shaped for each screen are updated from events and lag a little behind.", ["event-driven"]),
        l("event-sourcing", "Event sourcing", "Keep every change, not the total", "An account stored as its deposits and withdrawals instead of a balance; the balance is replayed from them, and snapshots speed that up.", ["cqrs"]),
      ],
    },
    {
      title: "Resilience",
      lessons: [
        shared("retries-and-circuit-breakers", "Timeouts, retries and circuit breakers", "Don't kick a slow service", "Shared with System Design: time limits, retries with backoff, and a breaker that stops calling a service that keeps failing."),
      ],
    },
    {
      title: "Deploying",
      lessons: [
        l("docker", "Docker", "Same box on a laptop and in production", "An app and its dependencies packed into an image built in layers; the same image runs as a container on a laptop and in production.", ["x:linux-processes"]),
        l("kubernetes", "Kubernetes", "Keep three running, whatever happens", "Pods are scheduled onto nodes; a crashed pod is replaced to keep the count; a Service gives them one stable address.", ["service-discovery", "docker", "x:linux-signals"]),
        l("service-mesh", "Service mesh", "Retries without touching the code", "A sidecar proxy beside each service handles retries, mutual TLS and traffic splits, so the service code doesn't have to.", ["x:retries-and-circuit-breakers", "kubernetes"]),
      ],
    },
    {
      title: "Observability",
      lessons: [
        l("logging-monitoring", "Logging and monitoring", "What happened, and is it bad?", "Structured logs carrying a request id flow from every service into one place; rate, errors and duration feed dashboards and alerts.", ["x:monolith-vs-microservices"]),
        l("distributed-tracing", "Distributed tracing", "Which hop made it slow?", "One request drawn as a waterfall of spans across five services shows the slow hop; the trace context travels in a header.", ["logging-monitoring"]),
      ],
    },
  ],
};
