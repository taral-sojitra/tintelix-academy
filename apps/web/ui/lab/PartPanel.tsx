"use client";

import { PARTS } from "@tintelix/content/lab";
import type { LabDesign, LabPart } from "@tintelix/schema";
import { Icon } from "../Icon";
import { removePart, setMachines, setShards, toggleLink } from "./design";
import { capacityLine, KIND_ICON } from "./wires";

interface Props {
  design: LabDesign;
  part: LabPart;
  onChange: (d: LabDesign) => void;
  /** Shown for Users: the challenge's traffic. */
  usersNote?: string;
  /** The challenge offers database shards. */
  shards?: boolean;
}

const replicas = (n: number) => `${n} read replica${n === 1 ? "" : "s"}`;

/** What a database's machines and shards mean, in the spec's words. */
function dbLine(machines: number, shards: number): string {
  if (shards === 1) return machines === 1 ? "One machine takes every read and write." : `1 primary for writes, ${replicas(machines - 1)}`;
  return machines === 1 ? `${shards} shards, each one machine taking its share of reads and writes` : `${shards} shards, each with 1 primary for writes and ${replicas(machines - 1)}`;
}

const MAX_SHARDS = 8;
const info0 = (p: LabPart) => PARTS[p.kind];

/** The selected part: what it is, how many machines, where it sends requests, and Remove. */
export function PartPanel({ design, part, onChange, usersNote, shards: offerShards = false }: Props) {
  const perShard = part.kind === "db" && (part.shards ?? 1) > 1;
  const machinesName = perShard ? `${info0(part).plural} per shard` : info0(part).plural;
  const info = PARTS[part.kind];
  const targets = info.sendsTo.flatMap((k) => design.parts.filter((p) => p.kind === k));
  const linked = (to: string) => design.links.some((l) => l.from === part.id && l.to === to);
  const missing = info.sendsTo.map((k) => PARTS[k].plural);
  return (
    <section className="lab-panel" aria-label={info.name}>
      <h3 className="lab-panel-head">
        <span className={`tx-tile sm k-${part.kind}`}>
          <Icon name={KIND_ICON[part.kind]} />
        </span>
        {info.name}
      </h3>
      <p className="lab-panel-about">
        {info.oneLine} {part.kind === "users" ? usersNote : `${capacityLine(part.kind)}.`}{" "}
        <a href={`/components#${info.component}`}>About this part</a>
      </p>
      <div className="lab-panel-row">
        {part.kind !== "users" && (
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
          <p className="lab-field-note">A database is the end of the line.</p>
        )}
      </div>
      {part.kind !== "users" && (
        <button type="button" className="btn sm ghost lab-remove" onClick={() => onChange(removePart(design, part.id))}>
          Remove
        </button>
      )}
    </section>
  );
}
