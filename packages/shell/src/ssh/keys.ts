/**
 * OpenSSH's key formats, written and read as OpenSSH 9.6 does: the unencrypted openssh-key-v1 private file, the
 * one-line public key, SHA256 fingerprints, the randomart picture and hashed known_hosts names. The key bytes are
 * made from the command that asked for them (machine, path and comment), not from randomness, so the same
 * ssh-keygen command makes the same key on a learner's machine and on the machine that ran the solution.
 */
import { b64, fromB64, sha256, utf8 } from "@tintelix/api";

export interface Key {
  /** The ed25519 public key, 32 bytes. */
  pub: Uint8Array;
  /** The ed25519 private key as OpenSSH stores it: 32 bytes of seed, then the public key. */
  secret: Uint8Array;
  comment: string;
}

const TYPE = "ssh-ed25519";
const MAGIC = "openssh-key-v1\0";
const BEGIN = "-----BEGIN OPENSSH PRIVATE KEY-----";
const END = "-----END OPENSSH PRIVATE KEY-----";

/** A key for `ssh-keygen` run on `host` writing `path` with `comment`: the same inputs give the same key. */
export function makeKey(host: string, path: string, comment: string): Key {
  const pub = sha256(utf8(`ssh-keygen\0${host}\0${path}\0${comment}`));
  const secret = new Uint8Array(64);
  secret.set(sha256(pub), 0);
  secret.set(pub, 32);
  return { pub, secret, comment };
}

// ---- SSH wire encoding ---------------------------------------------------------------------------------------------

class Writer {
  private parts: number[] = [];
  bytes(b: Uint8Array) {
    for (const x of b) this.parts.push(x);
    return this;
  }
  u32(n: number) {
    this.parts.push((n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255);
    return this;
  }
  string(b: Uint8Array | string) {
    const data = typeof b === "string" ? utf8(b) : b;
    return this.u32(data.length).bytes(data);
  }
  get length() {
    return this.parts.length;
  }
  done(): Uint8Array {
    return Uint8Array.from(this.parts);
  }
}

class Reader {
  private at = 0;
  constructor(private b: Uint8Array) {}
  u32(): number {
    if (this.at + 4 > this.b.length) throw new Error("short");
    const n = ((this.b[this.at]! << 24) | (this.b[this.at + 1]! << 16) | (this.b[this.at + 2]! << 8) | this.b[this.at + 3]!) >>> 0;
    this.at += 4;
    return n;
  }
  bytes(n: number): Uint8Array {
    if (this.at + n > this.b.length) throw new Error("short");
    const out = this.b.slice(this.at, this.at + n);
    this.at += n;
    return out;
  }
  string(): Uint8Array {
    return this.bytes(this.u32());
  }
  text(): string {
    return new TextDecoder().decode(this.string());
  }
}

/** The public key blob: string "ssh-ed25519", string key. */
export function publicBlob(pub: Uint8Array): Uint8Array {
  return new Writer().string(TYPE).string(pub).done();
}

/** The checkint OpenSSH writes twice in the private section; random there, made from the key here. */
const checkintOf = (key: Key) => {
  const h = sha256(key.secret);
  return ((h[0]! << 24) | (h[1]! << 16) | (h[2]! << 8) | h[3]!) >>> 0;
};

/** The private key file, as `ssh-keygen -N ''` writes it. */
export function privateFile(key: Key, checkint = checkintOf(key)): string {
  const priv = new Writer().u32(checkint).u32(checkint).string(TYPE).string(key.pub).string(key.secret).string(key.comment);
  // The private section pads to the cipher's block size, 8 for "none", with the bytes 1, 2, 3, ...
  for (let pad = 1; priv.length % 8 !== 0; pad++) priv.bytes(Uint8Array.of(pad));
  const body = new Writer().bytes(utf8(MAGIC)).string("none").string("none").string("").u32(1).string(publicBlob(key.pub)).string(priv.done()).done();
  const text = b64(body);
  const lines: string[] = [];
  for (let i = 0; i < text.length; i += 70) lines.push(text.slice(i, i + 70));
  return `${BEGIN}\n${lines.join("\n")}\n${END}\n`;
}

/** The key in a private key file, or null if it isn't an unencrypted ed25519 OpenSSH key. */
export function readPrivate(text: string): Key | null {
  const m = text.match(new RegExp(`${BEGIN}\\n([A-Za-z0-9+/=\\n]+)${END}`));
  if (!m) return null;
  const body = fromB64(m[1]!.replace(/\n/g, ""));
  if (!body) return null;
  try {
    const r = new Reader(body);
    if (new TextDecoder().decode(r.bytes(MAGIC.length)) !== MAGIC) return null;
    if (r.text() !== "none" || r.text() !== "none") return null;
    r.string();
    if (r.u32() !== 1) return null;
    r.string();
    const p = new Reader(r.string());
    if (p.u32() !== p.u32()) return null;
    if (p.text() !== TYPE) return null;
    const pub = p.string();
    const secret = p.string();
    const comment = p.text();
    return { pub, secret, comment };
  } catch {
    return null;
  }
}

/** The public key file's one line. */
export function publicLine(key: Key): string {
  return `${TYPE} ${b64(publicBlob(key.pub))} ${key.comment}\n`;
}

/** The blob and comment in a public key line (an authorized_keys or .pub line), or null. */
export function readPublic(line: string): { blob: Uint8Array; comment: string } | null {
  const m = line.trim().match(/^(ssh-ed25519|ssh-rsa|ecdsa-sha2-nistp256)\s+([A-Za-z0-9+/=]+)(?:\s+(.*))?$/);
  if (!m) return null;
  const blob = fromB64(m[2]!);
  return blob ? { blob, comment: m[3] ?? "" } : null;
}

/** The raw SHA-256 digest a fingerprint shows. */
export const fingerprintDigest = (blob: Uint8Array) => sha256(blob);

/** `SHA256:` and the digest in base64 without its padding, as ssh-keygen -l prints it. */
export function fingerprint(blob: Uint8Array): string {
  return `SHA256:${b64(fingerprintDigest(blob)).replace(/=+$/, "")}`;
}

/** OpenSSH's "drunken bishop" randomart for an ED25519 256 key's SHA256 fingerprint. */
export function randomart(digest: Uint8Array): string[] {
  const W = 17;
  const H = 9;
  const chars = " .o+=*BOX@%&#/^SE";
  const len = chars.length - 1;
  const field = Array.from({ length: W }, () => new Array<number>(H).fill(0));
  let x = Math.floor(W / 2);
  let y = Math.floor(H / 2);
  for (const byte of digest) {
    let input = byte;
    for (let b = 0; b < 4; b++) {
      x += input & 1 ? 1 : -1;
      y += input & 2 ? 1 : -1;
      x = Math.min(Math.max(x, 0), W - 1);
      y = Math.min(Math.max(y, 0), H - 1);
      if (field[x]![y]! < len - 2) field[x]![y]!++;
      input >>= 2;
    }
  }
  field[Math.floor(W / 2)]![Math.floor(H / 2)] = len - 1;
  field[x]![y] = len;
  const frame = (title: string) => {
    const left = Math.floor((W - title.length) / 2);
    return `+${"-".repeat(left)}${title}${"-".repeat(W - left - title.length)}+`;
  };
  const rows: string[] = [frame("[ED25519 256]")];
  for (let j = 0; j < H; j++) rows.push(`|${Array.from({ length: W }, (_, i) => chars[Math.min(field[i]![j]!, len)]).join("")}|`);
  rows.push(frame("[SHA256]"));
  return rows;
}

// ---- SHA-1 and HMAC-SHA1, for hashed known_hosts names -------------------------------------------------------------

function sha1(data: Uint8Array): Uint8Array {
  const ml = data.length * 8;
  const padded = new Uint8Array(((data.length + 9 + 63) >> 6) << 6);
  padded.set(data);
  padded[data.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(padded.length - 4, ml >>> 0);
  view.setUint32(padded.length - 8, Math.floor(ml / 2 ** 32));
  let [h0, h1, h2, h3, h4] = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476, 0xc3d2e1f0];
  const w = new Uint32Array(80);
  const rotl = (v: number, n: number) => ((v << n) | (v >>> (32 - n))) >>> 0;
  for (let off = 0; off < padded.length; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(off + i * 4);
    for (let i = 16; i < 80; i++) w[i] = rotl(w[i - 3]! ^ w[i - 8]! ^ w[i - 14]! ^ w[i - 16]!, 1);
    let [a, b, c, d, e] = [h0, h1, h2, h3, h4];
    for (let i = 0; i < 80; i++) {
      const [f, k] = i < 20 ? [(b & c) | (~b & d), 0x5a827999] : i < 40 ? [b ^ c ^ d, 0x6ed9eba1] : i < 60 ? [(b & c) | (b & d) | (c & d), 0x8f1bbcdc] : [b ^ c ^ d, 0xca62c1d6];
      const t = (rotl(a, 5) + (f >>> 0) + e + k + w[i]!) >>> 0;
      e = d;
      d = c;
      c = rotl(b, 30);
      b = a;
      a = t;
    }
    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
  }
  const out = new Uint8Array(20);
  const ov = new DataView(out.buffer);
  [h0, h1, h2, h3, h4].forEach((h, i) => ov.setUint32(i * 4, h));
  return out;
}

function hmacSha1(key: Uint8Array, data: Uint8Array): Uint8Array {
  const k = new Uint8Array(64);
  k.set(key.length > 64 ? sha1(key) : key);
  const inner = new Uint8Array(64 + data.length);
  const outer = new Uint8Array(64 + 20);
  for (let i = 0; i < 64; i++) {
    inner[i] = k[i]! ^ 0x36;
    outer[i] = k[i]! ^ 0x5c;
  }
  inner.set(data, 64);
  outer.set(sha1(inner), 64);
  return sha1(outer);
}

/** A known_hosts name hashed as HashKnownHosts writes it. */
export function hashHost(name: string, salt: Uint8Array): string {
  return `|1|${b64(salt)}|${b64(hmacSha1(salt, utf8(name)))}`;
}

/** Whether a known_hosts line's first field names `name`: hashed, or a comma list of names and * ? patterns. */
export function hostMatches(entry: string, name: string): boolean {
  const hashed = entry.match(/^\|1\|([A-Za-z0-9+/=]+)\|([A-Za-z0-9+/=]+)$/);
  if (hashed) {
    const salt = fromB64(hashed[1]!);
    return !!salt && hashHost(name, salt) === entry;
  }
  return entry.split(",").some((p) => new RegExp(`^${p.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".")}$`, "i").test(name));
}

/** The server's ED25519 host key, the same on every practice server. */
export const HOST_KEY: Key = makeKey("shop-server", "/etc/ssh/ssh_host_ed25519_key", "root@shop-server");

/** What `ssh-keygen -f path -C comment -N ''` writes on `host`: the private file and the .pub line. */
export function keyFiles(host: string, path: string, comment: string): { priv: string; pub: string } {
  const key = makeKey(host, path, comment);
  return { priv: privateFile(key), pub: publicLine(key) };
}
