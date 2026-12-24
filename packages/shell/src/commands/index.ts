import { BASIC } from "./basic";
import { ls } from "./ls";
import { MAKE } from "./make";
import type { Command } from "./types";

export type { Command, CommandContext } from "./types";

/** Every command the practice shell has, by name. */
export const COMMANDS: Map<string, Command> = new Map([...BASIC, ls, ...MAKE].map((c) => [c.name, c]));
