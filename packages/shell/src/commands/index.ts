import { ACCOUNTS } from "./accounts";
import { BASIC } from "./basic";
import { FIND } from "./find";
import { GREP } from "./grep";
import { TEXT } from "./text";
import { TIME } from "./time";
import { PS } from "./ps";
import { KILL } from "./kill";
import { SYSTEMD } from "./systemd";
import { SHELLS } from "./shells";
import { BACKUP } from "./backup";
import { CRONTAB } from "./crontab";
import { FLOW } from "./flow";
import { VARS } from "./vars";
import { APT } from "./apt";
import { JQ } from "./jq";
import { TREE } from "./tree";
import { ls } from "./ls";
import { MAKE } from "./make";
import { MOVE } from "./move";
import { PERMS } from "./perms";
import { READ } from "./read";
import { SUDO } from "./sudo";
import type { Command } from "./types";
import { SSH } from "./ssh";
import { NET } from "./net";
import { CURL } from "./curl";

export type { Command, CommandContext } from "./types";

/** Every command the practice shell has, by name. */
export const COMMANDS: Map<string, Command> = new Map([...BASIC, ls, ...MAKE, ...MOVE, ...READ, ...ACCOUNTS, ...SUDO, ...PERMS, ...GREP, ...FIND, ...TEXT, ...TIME, ...PS, ...KILL, ...SYSTEMD, ...SHELLS, ...BACKUP, ...CRONTAB, ...FLOW, ...VARS, ...APT, ...JQ, ...TREE, ...SSH, ...NET, ...CURL].map((c) => [c.name, c]));
