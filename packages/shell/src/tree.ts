import { byName, modeString, type Change, type Kind, type Node } from "./fs";
import { lsDate } from "./format";
import type { Shell } from "./shell";
import { accounts } from "./users";

/** One line of the file view: a file or folder, its ls -l columns, and how the last commands touched it. */
export interface TreeRow {
  path: string;
  name: string;
  depth: number;
  kind: Kind;
  mode: string;
  owner: string;
  group: string;
  size: number;
  date: string;
  target?: string;
  open: boolean;
  /** The working folder: "you are here". */
  here: boolean;
  change?: "new" | "changed";
  /** A folder this user can't list, as ls would refuse. */
  locked?: boolean;
  /** How many entries after the first 30 an open folder doesn't show. */
  more?: number;
}

const MAX_ROWS = 30;
const parentsOf = (path: string) => {
  const out = ["/"];
  const segs = path.split("/").filter(Boolean);
  for (let i = 1; i < segs.length; i++) out.push(`/${segs.slice(0, i).join("/")}`);
  return out;
};

/**
 * The tree from / down to where the shell is: every folder on the way open, the working folder's entries (hidden
 * ones too) shown, and whatever the commands created or changed marked, with the folders above it opened. It reads
 * the same file system ls does, so it always agrees with ls -l.
 */
export function treeView(shell: Shell, changes: Change[] = []): TreeRow[] {
  const { fs } = shell;
  const who = shell.who();
  const acc = accounts(fs);
  const here = fs.lookup(shell.cwd, who);
  const cwd = here.ok ? here.real : shell.cwd;
  const marks = new Map<string, "new" | "changed">();
  for (const c of changes) if (!marks.has(c.path)) marks.set(c.path, c.what === "created" ? "new" : "changed");
  const open = new Set([...parentsOf(cwd), cwd, ...[...marks.keys()].flatMap(parentsOf)]);
  const rows: TreeRow[] = [];

  const visit = (path: string, name: string, node: Node, depth: number) => {
    const listed = node.kind === "dir" ? fs.list(path, who) : null;
    const isOpen = !!listed?.ok && open.has(path);
    const row: TreeRow = {
      path,
      name,
      depth,
      kind: node.kind,
      mode: modeString(node),
      owner: acc.name(node.uid),
      group: acc.group(node.gid),
      size: fs.size(node),
      date: lsDate(node.mtime, shell.now),
      ...(node.target ? { target: node.target } : {}),
      open: isOpen,
      here: path === cwd,
      ...(marks.has(path) ? { change: marks.get(path) } : {}),
      ...(listed && !listed.ok ? { locked: true } : {}),
    };
    rows.push(row);
    if (!isOpen || !listed?.ok) return;
    const showHidden = path === cwd;
    const kids = listed.entries.filter(([n]) => showHidden || !n.startsWith(".") || marks.has(`${path === "/" ? "" : path}/${n}`)).sort((a, b) => byName(a[0], b[0]));
    if (kids.length > MAX_ROWS) row.more = kids.length - MAX_ROWS;
    for (const [n, child] of kids.slice(0, MAX_ROWS)) visit(`${path === "/" ? "" : path}/${n}`, n, child, depth + 1);
  };
  visit("/", "/", fs.lstat("/")!, 0);
  return rows;
}
