import { modeString, type Denial, type FileSystem, type Who } from "./fs";

export interface Accounts {
  /** A user's name, or the number as text when no line in /etc/passwd has it (as ls shows). */
  name(uid: number): string;
  group(gid: number): string;
  uid(name: string): number | undefined;
  /** A user's ids: their uid, their primary group, then every group that lists them. */
  who(name: string): Who | undefined;
  home(name: string): string | undefined;
}

const rows = (fs: FileSystem, path: string) =>
  (fs.lstat(path)?.content ?? "")
    .split("\n")
    .filter((l) => l && !l.startsWith("#"))
    .map((l) => l.split(":"));

/** Users and groups as the machine's own /etc/passwd and /etc/group say, read fresh each time. */
export function accounts(fs: FileSystem): Accounts {
  const users = rows(fs, "/etc/passwd").map(([name, , uid, gid, , home]) => ({ name: name!, uid: Number(uid), gid: Number(gid), home: home ?? "" }));
  const groups = rows(fs, "/etc/group").map(([name, , gid, members]) => ({ name: name!, gid: Number(gid), members: (members ?? "").split(",").filter(Boolean) }));
  return {
    name: (uid) => users.find((u) => u.uid === uid)?.name ?? String(uid),
    group: (gid) => groups.find((g) => g.gid === gid)?.name ?? String(gid),
    uid: (name) => users.find((u) => u.name === name)?.uid,
    who: (name) => {
      const u = users.find((x) => x.name === name);
      if (!u) return undefined;
      return { uid: u.uid, gids: [u.gid, ...groups.filter((g) => g.members.includes(name) && g.gid !== u.gid).map((g) => g.gid)] };
    },
    home: (name) => users.find((u) => u.name === name)?.home,
  };
}

const VERB = { read: "reading", write: "changing", search: "entering", create: "adding files to", delete: "removing files from", run: "running" } as const;
const OWNER_ONLY = { chmod: "its permissions", owner: "its owner or group" } as const;

/** Why a check said no, in one sentence: what the node is, who may do this to it, and who you are. */
export function explainDenial(denial: Denial, who: Who, acc: Accounts): string {
  const { node, need } = denial;
  const me = acc.name(who.uid);
  if (need === "chmod" || need === "owner") return `${denial.path} belongs to ${acc.name(node.uid)}: only its owner or root may change ${OWNER_ONLY[need]}, and you are ${me}.`;
  if (need === "give") return `Only root may give a file to another user, and you are ${me}; sudo chown runs it as root.`;
  if (need === "chgrp") return `You may move your own file only into a group you're in (${who.gids.map((g) => acc.group(g)).join(", ")}); ${acc.group(denial.group!)} isn't one of them.`;
  const verb = need === "read" && node.kind === "dir" ? "listing" : VERB[need];
  const bits = need === "read" ? 4 : need === "write" ? 2 : need === "create" || need === "delete" ? 3 : 1;
  const has = (shift: number) => ((node.mode >> shift) & bits) === bits;
  const owner = acc.name(node.uid);
  const group = acc.group(node.gid);
  if (denial.entry) return `${denial.path} is ${modeString(node)} ${owner} ${group}: the t (sticky bit) lets only a file's owner, the folder's owner or root remove it; this one belongs to ${acc.name(denial.entry.uid)}, and you are ${acc.name(who.uid)}.`;
  // Running needs an x bit even for root, so with none at all no one may run it.
  if (need === "run" && (node.mode & 0o111) === 0) return `${denial.path} is ${modeString(node)} ${owner} ${group}: no one can run it, root included, until it has an x permission.`;
  const can = ["root", ...(node.uid !== 0 && has(6) ? [owner] : []), ...(has(3) ? [`group ${group}`] : [])];
  const list = can.length === 1 ? can[0] : `${can.slice(0, -1).join(", ")} or ${can.at(-1)}`;
  return `${denial.path} is ${modeString(node)} ${owner} ${group}: ${verb} it needs ${list}, and you are ${acc.name(who.uid)}.`;
}
