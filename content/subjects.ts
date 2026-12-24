import type { Subject } from "@tintelix/schema";
import { apis } from "./apis/subject";
import { dsa } from "./dsa/subject";
import { linux } from "./linux/subject";
import { networks } from "./networks/subject";
import { sql } from "./sql/subject";
import { systemDesign } from "./system-design/subject";

const later = (id: Subject["id"], title: string, blurb: string, phase: number): Subject => ({ id, title, blurb, phase, modules: [] });

/** All seven subjects, in the HLD's order. System Design, Networks, APIs, Linux, SQL and DSA have lessons so far. */
export const subjects: Subject[] = [
  systemDesign,
  networks,
  apis,
  linux,
  later("microservices", "Microservices", "Services that call each other, fail, retry and trace their way to an answer.", 2),
  sql,
  dsa,
];
