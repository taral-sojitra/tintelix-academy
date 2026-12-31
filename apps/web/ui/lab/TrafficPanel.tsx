"use client";

import type { LabTraffic } from "@tintelix/schema";
import { setPartner } from "./design";
import { EMAIL_MS, EXTRA_START, FLOOD, HIT_PCT, PARTNER_MS, READS, WRITES, type FreeState } from "./free";
import { num } from "./wires";

const perSec = (v: number) => `${num(v)} a second`;
const ms = (v: number) => `${num(v)} ms`;

/** A slider over a list of values; a value that isn't in the list joins it, so it can be shown and kept. */
function Slider({ label, values, value, format, onChange }: { label: string; values: number[]; value: number; format: (v: number) => string; onChange: (v: number) => void }) {
  const list = values.includes(value) ? values : [...values, value].sort((a, b) => a - b);
  return (
    <div className="lab-slider">
      <span className="lab-field-label" aria-hidden>
        {label}
      </span>
      <span className="lab-slider-value" aria-hidden>
        {format(value)}
      </span>
      <input type="range" aria-label={label} aria-valuetext={format(value)} min={0} max={list.length - 1} step={1} value={list.indexOf(value)} onChange={(e) => onChange(list[Number(e.target.value)]!)} />
    </div>
  );
}

/** An extra switched on or off, with its one setting while it's on. */
function Extra({ label, on, onToggle, children }: { label: string; on: boolean; onToggle: () => void; children: React.ReactNode }) {
  return (
    <div className="lab-extra">
      <button type="button" className={`btn sm lab-toggle${on ? " on" : ""}`} aria-pressed={on} onClick={onToggle}>
        {label}
      </button>
      {on && children}
    </div>
  );
}

/** Free build's traffic: reads, writes and the hit rate, plus three extras. */
export function TrafficPanel({ state, onChange }: { state: FreeState; onChange: (s: FreeState) => void }) {
  const t = state.traffic;
  const set = (traffic: LabTraffic) => onChange({ ...state, traffic });
  const without = (k: "job" | "flood" | "partner"): LabTraffic => {
    const rest = { ...t };
    delete rest[k];
    return rest;
  };
  return (
    <section className="lab-traffic" aria-label="Traffic">
      <h2>Traffic</h2>
      <div className="lab-traffic-grid">
        <Slider label="Reads a second" values={READS} value={t.reads} format={perSec} onChange={(reads) => set({ ...t, reads })} />
        <Slider label="Writes a second" values={WRITES} value={t.writes} format={perSec} onChange={(writes) => set({ ...t, writes })} />
        <Slider label="Cache hit rate" values={HIT_PCT} value={Math.round(t.hitRate * 100)} format={(v) => `${v}%`} onChange={(v) => set({ ...t, hitRate: v / 100 })} />
      </div>
      <div className="lab-extras">
        <Extra label="Every write sends an email" on={!!t.job} onToggle={() => set(t.job ? without("job") : { ...t, job: { ms: EXTRA_START.emailMs, noun: "email" } })}>
          {t.job && <Slider label="Each email takes" values={EMAIL_MS} value={t.job.ms} format={ms} onChange={(v) => set({ ...t, job: { ms: v, noun: "email" } })} />}
        </Extra>
        <Extra label="One client floods it" on={!!t.flood} onToggle={() => set(t.flood ? without("flood") : { ...t, flood: EXTRA_START.flood })}>
          {t.flood && <Slider label="The flooding client sends" values={FLOOD} value={t.flood} format={perSec} onChange={(flood) => set({ ...t, flood })} />}
        </Extra>
        <Extra
          label="Writes call a payment partner"
          on={!!t.partner}
          onToggle={() => onChange(t.partner ? { design: setPartner(state.design, false), traffic: without("partner") } : { design: setPartner(state.design, true), traffic: { ...t, partner: { slowMs: EXTRA_START.partnerMs } } })}
        >
          {t.partner && <Slider label="The partner takes" values={PARTNER_MS} value={t.partner.slowMs} format={ms} onChange={(v) => set({ ...t, partner: { slowMs: v } })} />}
        </Extra>
      </div>
    </section>
  );
}
