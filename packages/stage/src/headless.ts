import type { Inputs, Lesson, SceneKind } from "@tintelix/schema";
import type { StepContext } from "./scenes/types";
import { Effects } from "./effects";
import { makeWire } from "./geometry";
import { buildStage } from "./render/dom";
import { rng } from "./rng";
import { scenes } from "./scenes";
import { Sim } from "./sim";

/**
 * What a learner reads on a lesson's stage at one step with these inputs, after `sec` seconds of play: the visible
 * boxes' text and widgets, then each number tile's value and note, joined with " | ". Built off-screen in the DOM
 * (no canvas, no loop), for checks such as "never '1 replicas'".
 */
export function stageText(lesson: Lesson, stepIndex: number, inputs: Inputs, sec = 3): string {
  const rand = rng(1);
  const fx = new Effects({ reducedMotion: true, rand });
  const scene = scenes[lesson.scene.kind as SceneKind]({ fx, rand, scene: lesson.scene });
  const host = document.createElement("div");
  const dom = buildStage(host, lesson.scene, { legend: scene.legend, chartLabel: scene.chart.label, nodeBody: (id, n) => scene.nodeBody(id, n) });
  scene.mount(dom.world);
  const visible = new Set(Object.entries(lesson.scene.nodes).filter(([, n]) => !n.hidden).map(([id]) => id));
  for (const s of lesson.steps.slice(0, stepIndex + 1)) {
    for (const id of s.scene?.add ?? []) visible.add(id);
    for (const id of s.scene?.remove ?? []) visible.delete(id);
  }
  let stepTime = 0;
  const ctx = (): StepContext => ({ step: lesson.steps[stepIndex]!, stepIndex, stepTime, simTime: stepTime, inputs, overridden: false, visible, model: lesson.model, playing: true, reducedMotion: true });
  scene.enterStep(ctx());
  const wires = Object.fromEntries(Object.entries(lesson.scene.wires).map(([k, w]) => [k, makeWire(w.from, w.to, 48, w.pace ?? 1, w.straight ?? false)]));
  const sim = new Sim({ wires, router: scene.router, rand, ratePerSec: scene.sim.ratePerSec, speed: 400, queues: scene.sim.queues ?? {}, exponential: scene.sim.exponential, trailLimit: fx.trailLimit });
  for (let k = Math.round(sec / 0.1); k > 0; k--) {
    scene.update(0.1, ctx(), sim);
    sim.step(0.1);
    for (const e of sim.drain()) scene.onEvent(e, ctx());
    stepTime += 0.1;
  }
  const out = lesson.model.run(scene.liveInputs(ctx()));
  scene.paintWidgets(out, ctx(), 1 / 30, sim);
  for (const el of [...dom.world.querySelectorAll<HTMLElement>("[data-node]")]) if (!visible.has(el.dataset.node!)) el.remove();
  for (const el of [...dom.world.querySelectorAll("[hidden]")]) el.remove();
  const words: string[] = [];
  const walk = document.createTreeWalker(dom.world, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) if (n.textContent?.trim()) words.push(n.textContent.trim());
  const tiles = scene.tiles(out, ctx()).flatMap((t) => [t.value, t.note]);
  return [...words, ...tiles].join(" | ");
}
