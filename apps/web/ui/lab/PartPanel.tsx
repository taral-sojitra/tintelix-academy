"use client";

import { DEFAULT_PARTS, PARTS } from "@tintelix/content/lab";
import type { LabDesign, LabPart, LabPartKind, LabTraffic } from "@tintelix/schema";
import { Icon } from "../Icon";
import { removePart, setBreaker, setLimit, setMachines, setShards, toggleLink } from "./design";
import { capacityLine, hasMachines, KIND_ICON, num } from "./wires";

interface Props {
  design: LabDesign;
  part: LabPart;
  onChange: (d: LabDesign) => void;
  /** Shown for Users: the challenge's traffic. */
  usersNote?: string;
  /** The challenge offers database shards. */
  shards?: boolean;
  /** The challenge's traffic: workers' capacity and the partner's time come from it. */
  traffic?: LabTraffic;
  /** The challenge has a payment partner, so app servers offer a circuit breaker. */
  partner?: boolean;
  /** The parts the challenge offers: only these are named when there's nothing to connect. */
  parts?: LabPartKind[];
}

/** Said for a part that sends nowhere. */
const END: Partial<Record<LabPartKind, string>> = {
  db: "A database is the end of the line.",
  workers: "Workers are the end of the line: each job ends with them.",
  partner: "Not yours to change: your app servers call it, and it answers.",
};

const replicas = (n: number) => `${n} read replica${n === 1 ? "" : "s"}`;

/** What a database's machines and shards mean, in the spec's words. */
function dbLine(machines: number, shards: number): string {
  if (shards === 1) return machines === 1 ? "One machine takes every read and write." : `1 primary for writes, ${replicas(machines - 1)}`;
  return machines === 1 ? `${shards} shards, each one machine taking its share of reads and writes` : `${shards} shards, each with 1 primary for writes and ${replicas(machines - 1)}`;
}

const MAX_SHARDS = 8;
const info0 = (p: LabPart) => PARTS[p.kind];

/** The selected part: what it is, how many machines, where it sends requests, and Remove. */
export function PartPanel({ design, part, onChange, usersNote, shards: offerShards = false, traffic, partner = false, parts = DEFAULT_PARTS }: Props) {
  const perShard = part.kind === "db" && (part.shards ?? 1) > 1;
  const machinesName = perShard ? `${info0(part).plural} per shard` : info0(part).plural;
  const info = PARTS[part.kind];
  const targets = info.sendsTo.flatMap((k) => design.parts.filter((p) => p.kind === k));
  const linked = (to: string) => design.links.some((l) => l.from === part.id && l.to === to);
  // The partner can't be added, so it's never one to add.
  const missing = info.sendsTo.filter((k) => k !== "partner" && parts.includes(k)).map((k) => PARTS[k].plural);
  return (
    <section className="lab-panel" aria-label={info.name}>
      <h3 className="lab-panel-head">
        <span className={`tx-tile sm k-${part.kind}`}>
          <Icon name={KIND_ICON[part.kind]} />
        </span>
        {info.name}
      </h3>
      <p className="lab-panel-about">
        {info.oneLine} {part.kind === "users" ? usersNote : part.kind === "partner" ? (traffic?.partner ? `Today it takes ${num(traffic.partner.slowMs)} ms to answer.` : "") : `${capacityLine(part.kind, traffic)}.`}{" "}
        <a href={info.about}>About this part</a>
      </p>
      <div className="lab-panel-row">
        {hasMachines(part.kind) && (
          <div className="lab-field">
            <span className="lab-field-label">{part.kind === "db" && (part.shards ?? 1) > 1 ? "Machines per shard" : "Machines"}</span>
            <span className="lab-stepper">
              <button type="button" className="btn sm" aria-label={`Fewer ${machinesName}`} disabled={part.machines <= 1} onClick={() => onChange(setMachines(design, part.id, part.machines - 1))}>
                −
              </button>
              <span className="lab-machines">{part.machines}</span>
              <button type="button" className="btn sm" aria-label={`More ${machinesName}`} disabled={part.machines >= info.maxMachines} onClick={() => onChange(setMachines(design, part.id, part.machines + 1))}>
                +
              </button>
            </span>
            {part.kind === "db" && <span className="lab-field-note">{dbLine(part.machines, part.shards ?? 1)}</span>}
          </div>
        )}
        {part.kind === "db" && offerShards && (
          <div className="lab-field">
            <span className="lab-field-label">Shards</span>
            <span className="lab-stepper">
              <button type="button" className="btn sm" aria-label="Fewer shards" disabled={(part.shards ?? 1) <= 1} onClick={() => onChange(setShards(design, part.id, (part.shards ?? 1) - 1))}>
                −
              </button>
              <span className="lab-machines">{part.shards ?? 1}</span>
              <button type="button" className="btn sm" aria-label="More shards" disabled={(part.shards ?? 1) >= MAX_SHARDS} onClick={() => onChange(setShards(design, part.id, (part.shards ?? 1) + 1))}>
                +
              </button>
            </span>
            <span className="lab-field-note">Split by key: writes and reads spread across them.</span>
          </div>
        )}
        {part.kind === "gateway" && (
          <div className="lab-field">
            <span className="lab-field-label">Rate limit</span>
            <button type="button" className={`btn sm lab-toggle${part.limit ? " on" : ""}`} aria-pressed={!!part.limit} onClick={() => onChange(setLimit(design, part.id, !part.limit))}>
              Limit each client to 100 a second
            </button>
          </div>
        )}
        {part.kind === "app" && partner && (
          <div className="lab-field">
            <span className="lab-field-label">Circuit breaker</span>
            <button type="button" className={`btn sm lab-toggle${part.breaker ? " on" : ""}`} aria-pressed={!!part.breaker} onClick={() => onChange(setBreaker(design, part.id, !part.breaker))}>
              Circuit breaker on calls to the payment partner
            </button>
          </div>
        )}
        {info.sendsTo.length ? (
          <div className="lab-field" role="group" aria-label="Sends requests to">
            <span className="lab-field-label" aria-hidden="true">
              Sends requests to
            </span>
            {targets.length ? (
              <span className="lab-toggles">
                {targets.map((t) => (
                  <button key={t.id} type="button" className={`btn sm lab-toggle${linked(t.id) ? " on" : ""}`} aria-pressed={linked(t.id)} onClick={() => onChange(toggleLink(design, part.id, t.id))}>
                    {PARTS[t.kind].name}
                  </button>
                ))}
              </span>
            ) : (
              <span className="lab-field-note">Nothing to connect yet. Add {missing.join(" or ")} first.</span>
            )}
          </div>
        ) : (
          <p className="lab-field-note">{END[part.kind]}</p>
        )}
      </div>
      {hasMachines(part.kind) && (
        <button type="button" className="btn sm ghost lab-remove" onClick={() => onChange(removePart(design, part.id))}>
          Remove
        </button>
      )}
    </section>
  );
}
