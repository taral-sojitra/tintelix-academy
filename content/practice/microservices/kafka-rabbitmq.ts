import type { Question } from "@tintelix/schema";

export const kafkaRabbitmqQuestions: Question[] = [
  {
    id: "mq-new-queue",
    lesson: "ms-kafka-rabbitmq",
    step: "new-reader",
    level: 1,
    type: "choice",
    prompt: "In RabbitMQ, Analytics gets a new queue bound to order.placed today. What's in it at first?",
    options: ["Nothing: earlier orders were deleted on ack", "Every order placed in the last week", "Every order Email hasn't read yet"],
    answer: 0,
    why: "Each message was deleted once Email and Loyalty acknowledged it. A new queue starts empty and only gets orders from now on.",
  },
  {
    id: "mq-kafka-stored",
    lesson: "ms-kafka-rabbitmq",
    step: "kafka",
    level: 2,
    type: "number",
    prompt: "Orders appends 50 events a minute to a Kafka topic that keeps a week of them. How many messages does the topic hold?",
    answer: 504000,
    unit: "messages",
    trap: 72000,
    why: "50 a minute × 1,440 minutes a day × 7 days = 504,000. Reading removes nothing: each reader just moves its own offset.",
    model: { inputs: { mode: 2, ordersPerMin: 50, retentionDays: 7 }, output: "storedMsgs" },
  },
  {
    id: "mq-more-consumers",
    lesson: "ms-kafka-rabbitmq",
    step: "partitions",
    level: 2,
    type: "choice",
    prompt: "A topic has 6 partitions, and Analytics' consumer group already has 6 consumers. What do 4 more consumers in the group add?",
    options: ["Nothing: the 4 extra consumers sit idle", "Speed: the group reads 10/6 as fast as now", "Order: each event is read by two consumers"],
    answer: 0,
    why: "Within one group each partition goes to exactly one consumer, so 6 partitions keep at most 6 busy. More speed needs more partitions.",
  },
];
