import type { Subject } from "@tintelix/schema";
import { apis } from "./apis/subject";
import { dsa } from "./dsa/subject";
import { linux } from "./linux/subject";
import { microservices } from "./microservices/subject";
import { networks } from "./networks/subject";
import { sql } from "./sql/subject";
import { systemDesign } from "./system-design/subject";

/** All seven subjects, in the HLD's order. */
export const subjects: Subject[] = [
  systemDesign,
  networks,
  apis,
  linux,
  microservices,
  sql,
  dsa,
];
