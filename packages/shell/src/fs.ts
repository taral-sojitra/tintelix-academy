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
  /** A device node: /dev/null swallows what's written and reads empty. */
  device?: "null";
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
  /** chmod and owner: only the owner or root may; give: only root may hand a file to another user; chgrp: not one of your groups. */
  need: Need | "create" | "delete" | "run" | "chmod" | "owner" | "give" | "chgrp";
  node: Node;
  /** In a sticky folder, the entry whose owner decides who may remove it. */
  entry?: Node;
  /** For chgrp: the group asked for. */
  group?: number;
}

export type FsError = { code: "ENOENT" | "ENOTDIR" | "EACCES" | "EISDIR" | "EEXIST" | "ENOTEMPTY" | "EPERM" | "EINVAL"; path: string; denial?: Denial };
/** What a command did to the tree, for the file view's marks; a removal keeps a copy of what went. */
export type Change = { path: string; what: "created" | "modified" } | { path: string; what: "removed"; node: Node };
export type Found = { ok: true; node: Node; real: string } | { ok: false; error: FsError };
export type Done = { ok: true } | { ok: false; error: FsError };

/** A path's last name and the folder it lives in, with the entry there if any (a link is not followed). */
type Slot = { ok: true; parent: Node; dir: string; name: string; path: string; node?: Node; dot: boolean; slash: boolean } | { ok: false; error: FsError };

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
      if (n.device) return { ok: true };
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

  /** The folder a path's last name lives in, needing search on it; "." and ".." as the last name are flagged. */
  private slot(abs: string, who: Who): Slot {
    const slash = abs.length > 1 && abs.endsWith("/");
    const trimmed = abs.replace(/\/+$/, "") || "/";
    const cut = trimmed.lastIndexOf("/");
    const name = trimmed === "/" ? "." : trimmed.slice(cut + 1);
    const parent = this.lookup(trimmed === "/" ? "/" : trimmed.slice(0, cut) || "/", who);
    if (!parent.ok) return { ok: false, error: { ...parent.error, path: abs } };
    if (parent.node.kind !== "dir") return fail("ENOTDIR", abs);
    if (!this.can(parent.node, who, "exec")) return fail("EACCES", abs, { path: parent.real, need: "search", node: parent.node });
    const dot = name === "." || name === "..";
    const path = parent.real === "/" ? `/${name}` : `${parent.real}/${name}`;
    return { ok: true, parent: parent.node, dir: parent.real, name, path, node: dot ? parent.node : parent.node.children!.get(name), dot, slash };
  }

  private canAdd(folder: Node, who: Who): boolean {
    return this.can(folder, who, "write") && this.can(folder, who, "exec");
  }

  /** Removing an entry needs write and search on its folder; in a sticky folder, also owning the entry or the folder. */
  private mayRemove(s: Extract<Slot, { ok: true }>, entry: Node, who: Who, abs: string): { ok: false; error: FsError } | null {
    if (!this.canAdd(s.parent, who)) return fail("EACCES", abs, { path: s.dir, need: "delete", node: s.parent });
    if (s.parent.mode & 0o1000 && who.uid !== 0 && who.uid !== entry.uid && who.uid !== s.parent.uid) return fail("EPERM", abs, { path: s.dir, need: "delete", node: s.parent, entry });
    return null;
  }

  /** Makes a symbolic link (ln -s): mode 0o777, the maker's uid and primary group, pointing at `target` as written. */
  symlink(abs: string, target: string, who: Who, now: number): Done {
    const s = this.slot(abs, who);
    if (!s.ok) return s;
    if (s.node) return fail("EEXIST", abs);
    if (!this.canAdd(s.parent, who)) return fail("EACCES", abs, { path: s.dir, need: "create", node: s.parent });
    s.parent.children!.set(s.name, { kind: "link", mode: 0o777, uid: who.uid, gid: who.gids[0] ?? who.uid, mtime: now, target });
    s.parent.mtime = now;
    this.changes.push({ path: s.path, what: "created" });
    return { ok: true };
  }

  /** Makes a folder: mode 0o777 without the umask's bits, the maker's uid and primary group. */
  mkdir(abs: string, who: Who, now: number, umask: number): Done {
    const s = this.slot(abs, who);
    if (!s.ok) return s;
    if (s.node) return fail("EEXIST", abs);
    if (!this.canAdd(s.parent, who)) return fail("EACCES", abs, { path: s.dir, need: "create", node: s.parent });
    s.parent.children!.set(s.name, { kind: "dir", mode: 0o777 & ~umask, uid: who.uid, gid: who.gids[0] ?? who.uid, mtime: now, children: new Map() });
    s.parent.mtime = now;
    this.changes.push({ path: s.path, what: "created" });
    return { ok: true };
  }

  /** Removes a file or link (unlink), or with `dir` an empty folder (rmdir), in the order the kernel checks. */
  remove(abs: string, who: Who, now: number, opts: { dir: boolean }): Done {
    const s = this.slot(abs, who);
    if (!s.ok) return s;
    if (s.dot) return fail("EINVAL", abs);
    const n = s.node;
    if (!n) return fail("ENOENT", abs);
    if (s.slash && n.kind !== "dir") return fail("ENOTDIR", abs);
    const refused = this.mayRemove(s, n, who, abs);
    if (refused) return refused;
    if (opts.dir && n.kind !== "dir") return fail("ENOTDIR", abs);
    if (!opts.dir && n.kind === "dir") return fail("EISDIR", abs);
    if (n.kind === "dir" && n.children!.size) return fail("ENOTEMPTY", abs);
    s.parent.children!.delete(s.name);
    s.parent.mtime = now;
    this.changes.push({ path: s.path, what: "removed", node: { ...n } });
    return { ok: true };
  }

  /** Moves an entry whole (rename): it keeps its owner, mode and time. A folder can't go inside itself. */
  rename(from: string, to: string, who: Who, now: number): Done {
    const a = this.slot(from, who);
    if (!a.ok) return a;
    if (a.dot) return fail("EINVAL", from);
    const n = a.node;
    if (!n) return fail("ENOENT", from);
    if (a.slash && n.kind !== "dir") return fail("ENOTDIR", from);
    const b = this.slot(to, who);
    if (!b.ok) return b;
    if (b.dot) return fail("EINVAL", to);
    if (b.slash && n.kind !== "dir") return fail("ENOTDIR", to);
    if (b.node === n) return { ok: true };
    if (n.kind === "dir" && (b.dir === a.path || b.dir.startsWith(`${a.path}/`))) return fail("EINVAL", to);
    const refused = this.mayRemove(a, n, who, from) ?? (b.node ? this.mayRemove(b, b.node, who, to) : null);
    if (refused) return refused;
    if (!b.node && !this.canAdd(b.parent, who)) return fail("EACCES", to, { path: b.dir, need: "create", node: b.parent });
    // A folder moving to another folder changes its own "..", so it needs write on itself too.
    if (n.kind === "dir" && a.dir !== b.dir && !this.can(n, who, "write")) return fail("EACCES", from, { path: a.path, need: "write", node: n });
    if (b.node) {
      if (n.kind === "dir" && b.node.kind !== "dir") return fail("ENOTDIR", to);
      if (n.kind !== "dir" && b.node.kind === "dir") return fail("EISDIR", to);
      if (b.node.kind === "dir" && b.node.children!.size) return fail("ENOTEMPTY", to);
    }
    a.parent.children!.delete(a.name);
    b.parent.children!.set(b.name, n);
    a.parent.mtime = now;
    b.parent.mtime = now;
    this.changes.push({ path: a.path, what: "removed", node: { ...n } }, { path: b.path, what: "created" });
    return { ok: true };
  }

  /** Sets a file's time to now, which its owner, root or anyone who may write it can do; creates it empty if asked. */
  touch(abs: string, who: Who, now: number, opts: { umask: number; create: boolean }): Done {
    const found = this.lookup(abs, who);
    if (found.ok) {
      const n = found.node;
      if (who.uid !== 0 && who.uid !== n.uid && !this.can(n, who, "write")) return fail("EACCES", abs, { path: found.real, need: "write", node: n });
      n.mtime = now;
      this.changes.push({ path: found.real, what: "modified" });
      return { ok: true };
    }
    if (found.error.code !== "ENOENT" || !opts.create) return found;
    return this.write(abs, "", who, now, { umask: opts.umask });
  }

  /**
   * Copies a file's bytes to a path (replacing a file there, which keeps its mode). A new copy gets the source's mode
   * without the umask's bits and the copier's ids, as cp without -p. On failure, `side` says which path refused.
   */
  copyFile(from: string, to: string, who: Who, now: number, umask: number): { ok: true } | { ok: false; error: FsError; side: "from" | "to" } {
    const src = this.lookup(from, who);
    if (!src.ok) return { ...src, side: "from" };
    if (src.node.kind === "dir") return { ...fail("EISDIR", from), side: "from" };
    if (!this.can(src.node, who, "read")) return { ...fail("EACCES", from, { path: src.real, need: "read", node: src.node }), side: "from" };
    const fresh = !this.lookup(to, who).ok;
    const w = this.write(to, src.node.content ?? "", who, now, { umask });
    if (!w.ok) return { ...w, side: "to" };
    const made = this.lookup(to, who);
    if (fresh && made.ok) {
      made.node.mode = src.node.mode & 0o777 & ~umask;
      if (src.node.size !== undefined) made.node.size = src.node.size;
    }
    return { ok: true };
  }

  /** Sets a mode (chmod), following links. Only the owner or root may; a user's setgid needs the file's group to be theirs. */
  chmod(abs: string, who: Who, mode: number): Done {
    const found = this.lookup(abs, who);
    if (!found.ok) return found;
    const n = found.node;
    if (who.uid !== 0 && who.uid !== n.uid) return fail("EPERM", abs, { path: found.real, need: "chmod", node: n });
    // The kernel drops setgid silently when the caller isn't in the file's group.
    n.mode = who.uid !== 0 && !who.gids.includes(n.gid) ? mode & ~0o2000 & 0o7777 : mode & 0o7777;
    this.changes.push({ path: found.real, what: "modified" });
    return { ok: true };
  }

  /**
   * Sets an owner and group (chown), following links; null leaves one as it is. Root may do anything; an owner may only
   * move the file into one of their groups. A program changing hands loses setuid (and setgid, when the group may run it).
   */
  chown(abs: string, who: Who, uid: number | null, gid: number | null): Done {
    const found = this.lookup(abs, who);
    if (!found.ok) return found;
    const n = found.node;
    if (uid === null && gid === null) return { ok: true };
    if (who.uid !== 0) {
      const denial = (need: Denial["need"], extra: Partial<Denial> = {}) => fail("EPERM", abs, { path: found.real, need, node: n, ...extra });
      if (who.uid !== n.uid) return denial("owner");
      if (uid !== null && uid !== n.uid) return denial("give");
      if (gid !== null && gid !== n.gid && !who.gids.includes(gid)) return denial("chgrp", { group: gid });
    }
    if (uid !== null) n.uid = uid;
    if (gid !== null) n.gid = gid;
    if (n.kind === "file") {
      if (n.mode & 0o111) n.mode &= ~0o4000;
      if (n.mode & 0o010) n.mode &= ~0o2000;
    }
    this.changes.push({ path: found.real, what: "modified" });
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
  const type = node.device ? "c" : node.kind === "dir" ? "d" : node.kind === "link" ? "l" : "-";
  const triad = (shift: number, special: boolean, letter: string) => {
    const r = m & (4 << shift) ? "r" : "-";
    const w = m & (2 << shift) ? "w" : "-";
    const x = m & (1 << shift);
    return r + w + (special ? (x ? letter : letter.toUpperCase()) : x ? "x" : "-");
  };
  return type + triad(6, (m & 0o4000) !== 0, "s") + triad(3, (m & 0o2000) !== 0, "s") + triad(0, (m & 0o1000) !== 0, "t");
}
