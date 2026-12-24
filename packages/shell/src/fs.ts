/**
 * The practice machine's file system: a tree of nodes in memory, with the owners, groups and mode bits a real Linux
 * keeps, and the same checks the kernel makes (the Linux design, "The practice machine").
 */

export type Kind = "file" | "dir" | "link";

export interface Node {
  kind: Kind;
  /** Permission bits, with setuid, setgid and sticky above them: 0o7777. */
  mode: number;
  uid: number;
  gid: number;
  /** Unix seconds. */
  mtime: number;
  content?: string;
  /** The size ls shows, for program files whose real bytes the simulation doesn't keep. */
  size?: number;
  children?: Map<string, Node>;
  target?: string;
}

/** Who is asking: a user id and every group the user is in, primary first. */
export interface Who {
  uid: number;
  gids: number[];
}

export type Need = "read" | "write" | "search";

/** A refused check: which node said no, and what was needed of it. */
export interface Denial {
  path: string;
  need: Need | "create" | "run";
  node: Node;
}

export type FsError = { code: "ENOENT" | "ENOTDIR" | "EACCES" | "EISDIR" | "EEXIST"; path: string; denial?: Denial };
export type Change = { path: string; what: "created" | "modified" };
export type Found = { ok: true; node: Node; real: string } | { ok: false; error: FsError };

const MAX_HOPS = 40;
const BIT = { read: 4, write: 2, exec: 1 } as const;
const utf8 = new TextEncoder();

const fail = (code: FsError["code"], path: string, denial?: Denial): { ok: false; error: FsError } => ({ ok: false, error: { code, path, ...(denial ? { denial } : {}) } });
const segments = (abs: string) => abs.split("/").filter((s) => s && s !== ".");
const join = (segs: string[]) => `/${segs.join("/")}`;

/** Names in the order ls uses under C.UTF-8: byte by byte. */
export const byName = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

export class FileSystem {
  readonly changes: Change[] = [];

  private constructor(private readonly root: Node) {}

  /** A file system holding only /, owned by root. */
  static empty(mtime = 0): FileSystem {
    return new FileSystem({ kind: "dir", mode: 0o755, uid: 0, gid: 0, mtime, children: new Map() });
  }

  /** A path made absolute and tidy, without looking at the disk: what bash keeps as the working directory. */
  normalize(cwd: string, path: string): string {
    const out = path.startsWith("/") ? [] : segments(cwd);
    for (const s of path.split("/")) {
      if (!s || s === ".") continue;
      if (s === "..") out.pop();
      else out.push(s);
    }
    return join(out);
  }

  /** The node at a path, with no checks and no symlinks followed. */
  lstat(abs: string): Node | undefined {
    let node: Node | undefined = this.root;
    for (const s of segments(abs)) {
      node = node?.kind === "dir" ? node.children!.get(s) : undefined;
      if (!node) return undefined;
    }
    return node;
  }

  /** Whether `who` may read, write or execute (search, for a folder) this node. Root may do anything but run a file no one can. */
  can(node: Node, who: Who, need: "read" | "write" | "exec"): boolean {
    if (who.uid === 0) return need !== "exec" || node.kind === "dir" || (node.mode & 0o111) !== 0;
    const shift = node.uid === who.uid ? 6 : who.gids.includes(node.gid) ? 3 : 0;
    return ((node.mode >> shift) & BIT[need]) !== 0;
  }

  /** Walks to a path, needing search on every folder passed through and following symlinks (the last one only if asked). */
  lookup(abs: string, who: Who, follow = true): Found {
    // "." and ".." stay in the walk, and a trailing slash counts as a final ".", so each needs a folder before it.
    let parts = abs.split("/").filter(Boolean);
    if (abs.length > 1 && abs.endsWith("/")) parts.push(".");
    let node = this.root;
    let real: string[] = [];
    let hops = 0;
    for (let i = 0; i < parts.length; i++) {
      const name = parts[i]!;
      if (name === "." || name === "..") {
        if (node.kind !== "dir") return fail("ENOTDIR", abs);
        if (name === "..") {
          real.pop();
          node = this.lstat(join(real))!;
        }
        continue;
      }
      if (node.kind !== "dir") return fail("ENOTDIR", abs);
      if (!this.can(node, who, "exec")) return fail("EACCES", abs, { path: join(real), need: "search", node });
      const child = node.children!.get(name);
      if (!child) return fail("ENOENT", abs);
      if (child.kind === "link" && (i < parts.length - 1 || follow)) {
        if (++hops > MAX_HOPS) return fail("ENOENT", abs);
        const target = child.target!;
        parts = [...(target.startsWith("/") ? [] : real), ...target.split("/").filter(Boolean), ...parts.slice(i + 1)];
        node = this.root;
        real = [];
        i = -1;
        continue;
      }
      node = child;
      real.push(name);
    }
    return { ok: true, node, real: join(real) };
  }

  /** A folder's entries, sorted by name; needs read on the folder. */
  list(abs: string, who: Who): { ok: true; entries: [string, Node][]; real: string } | { ok: false; error: FsError } {
    const found = this.lookup(abs, who);
    if (!found.ok) return found;
    if (found.node.kind !== "dir") return fail("ENOTDIR", abs);
    if (!this.can(found.node, who, "read")) return fail("EACCES", abs, { path: found.real, need: "read", node: found.node });
    return { ok: true, entries: [...found.node.children!].sort((a, b) => byName(a[0], b[0])), real: found.real };
  }

  /** A file's text; needs read on the file. */
  read(abs: string, who: Who): { ok: true; content: string } | { ok: false; error: FsError } {
    const found = this.lookup(abs, who);
    if (!found.ok) return found;
    if (found.node.kind === "dir") return fail("EISDIR", abs);
    if (!this.can(found.node, who, "read")) return fail("EACCES", abs, { path: found.real, need: "read", node: found.node });
    return { ok: true, content: found.node.content ?? "" };
  }

  /**
   * Writes a file, replacing or appending. An existing file needs write; a new one needs write and search on its
   * folder, and gets mode 0o666 without the umask's bits, the writer's uid and primary group.
   */
  write(abs: string, text: string, who: Who, now: number, opts: { umask: number; append?: boolean }): { ok: true } | { ok: false; error: FsError } {
    const found = this.lookup(abs, who);
    if (found.ok) {
      const n = found.node;
      if (n.kind === "dir") return fail("EISDIR", abs);
      if (!this.can(n, who, "write")) return fail("EACCES", abs, { path: found.real, need: "write", node: n });
      n.content = opts.append ? (n.content ?? "") + text : text;
      delete n.size;
      n.mtime = now;
      this.changes.push({ path: found.real, what: "modified" });
      return { ok: true };
    }
    if (found.error.code !== "ENOENT") return found;
    // A name ending in / or a dot can only be a folder, and a file can't be written there.
    if (/\/\.{0,2}$/.test(abs)) return fail("EISDIR", abs);
    const segs = segments(abs);
    const name = segs.pop();
    const parent = this.lookup(join(segs), who);
    if (!parent.ok) return { ok: false, error: { ...parent.error, path: abs } };
    if (parent.node.kind !== "dir" || !name) return fail("ENOTDIR", abs);
    if (!this.can(parent.node, who, "write") || !this.can(parent.node, who, "exec")) return fail("EACCES", abs, { path: parent.real, need: "create", node: parent.node });
    parent.node.children!.set(name, { kind: "file", mode: 0o666 & ~opts.umask, uid: who.uid, gid: who.gids[0] ?? who.uid, mtime: now, content: text });
    this.changes.push({ path: parent.real === "/" ? `/${name}` : `${parent.real}/${name}`, what: "created" });
    return { ok: true };
  }

  /** Puts a node in place while building the machine: no checks, no change logged. The folder above must exist. */
  add(abs: string, node: Node): void {
    const segs = segments(abs);
    const name = segs.pop()!;
    const parent = this.lstat(join(segs));
    if (parent?.kind !== "dir") throw new Error(`add: no folder at ${join(segs)}`);
    parent.children!.set(name, node);
  }

  /** The size ls shows: bytes of a file, 4096 for a folder, the target's length for a link. */
  size(node: Node): number {
    if (node.kind === "dir") return 4096;
    if (node.kind === "link") return node.target!.length;
    return node.size ?? utf8.encode(node.content ?? "").length;
  }
}

/** A node's type and mode as ls -l writes them: drwxr-xr-x, -rw-r-----, lrwxrwxrwx, drwxrwxrwt. */
export function modeString(node: Node): string {
  const m = node.mode;
  const type = node.kind === "dir" ? "d" : node.kind === "link" ? "l" : "-";
  const triad = (shift: number, special: boolean, letter: string) => {
    const r = m & (4 << shift) ? "r" : "-";
    const w = m & (2 << shift) ? "w" : "-";
    const x = m & (1 << shift);
    return r + w + (special ? (x ? letter : letter.toUpperCase()) : x ? "x" : "-");
  };
  return type + triad(6, (m & 0o4000) !== 0, "s") + triad(3, (m & 0o2000) !== 0, "s") + triad(0, (m & 0o1000) !== 0, "t");
}
