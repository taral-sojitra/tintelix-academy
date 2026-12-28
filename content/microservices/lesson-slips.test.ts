import { lessons } from "../index";
import { dockerSteps } from "./docker/steps";
import { eventDrivenSteps } from "./event-driven/steps";
import { kafkaRabbitSteps } from "./kafka-rabbitmq/steps";
import { kubernetesSteps } from "./kubernetes/steps";
import { loggingSteps } from "./logging-monitoring/steps";
import { boundariesSteps } from "./service-boundaries/steps";

type Step = { id: string; text: string[] };
const text = (steps: Step[], id: string) => steps.find((s) => s.id === id)!.text.join(" ");

// Slips found by PR 5's content check, read in the rendered lessons.
describe("Microservices lesson text", () => {
  it("service boundaries: the wrong-lines figures read as one sentence", () => {
    expect(text(boundariesSteps, "wrong-lines")).toContain("**{capCoordinated}** of this week's {changesPerWeek} {capCoordinated:needs|need} two teams, and there are **{capDeploys}** deploys");
  });

  it("Kafka: the group's ceiling isn't tied to the partitions it has spare, and replay is one consumer's rate", () => {
    const partitions = text(kafkaRabbitSteps, "partitions");
    expect(partitions).toContain("The group can read up to **{groupRate}** messages a minute; consumers beyond the partitions would add nothing.");
    expect(partitions).not.toContain("More consumers than partitions adds nothing: the group");
    const replay = text(kafkaRabbitSteps, "replay");
    expect(replay).toContain("with one consumer for now");
    expect(replay).toContain("One Analytics consumer processes {readRate} messages a minute");
  });

  it("Docker: says why 28 fit on 16 GB, and that the kill needs swap off", () => {
    const limits = text(dockerSteps, "limits");
    expect(limits).toContain("less a tenth kept for the system");
    expect(limits).toContain("with swap off, as on most container hosts");
  });

  it("Kubernetes: the rolling update follows its slider, and connection balancing points to lesson 5", () => {
    const rolling = text(kubernetesSteps, "rolling-update");
    expect(rolling).not.toContain("with none allowed down");
    expect(rolling).toContain("an old one stops only while **{minReady}** or more pods are ready");
    expect(text(kubernetesSteps, "service")).toContain("(connections, not calls: lesson 5)");
  });

  it("event-driven: an order's state doesn't wait on an email being delivered", () => {
    const events = text(eventDrivenSteps, "events");
    expect(events).not.toContain("until the confirmation email arrives");
    expect(events).toContain("until Payments and Stock have done their part");
  });

  it("logging: the 15 GB a day can be checked from the text", () => {
    expect(text(loggingSteps, "central-logs")).toContain("about 300 bytes each; across 5 services and {requestsPerDay} requests a day");
  });

  it("never puts \"a\" in front of a live number, which reads \"a 8 s\" or \"a 11 ms\"", () => {
    const ms = lessons.filter((l) => l.id.startsWith("ms-"));
    expect(ms).toHaveLength(15);
    // Every string in the lesson: steps, notes, cheatsheet, scene tiles, control readouts; "A {" at a sentence start too.
    const strings = (x: unknown): string[] => (typeof x === "string" ? [x] : Array.isArray(x) ? x.flatMap(strings) : x && typeof x === "object" ? Object.values(x).flatMap(strings) : []);
    const found = ms.flatMap((l) => strings(l).filter((t) => /\ba \*{0,2}\{/i.test(t)).map((t) => `${l.id}: ${t.slice(0, 70)}`));
    expect(found).toEqual([]);
  });
});
