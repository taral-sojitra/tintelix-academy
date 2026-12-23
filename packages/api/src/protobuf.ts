/**
 * Protocol Buffers' wire format, just enough to show what a message looks like on the wire: each field is a tag
 * (field number << 3 | wire type) and its value, varints for integers and a length before strings. As in proto3, a field
 * holding its zero value isn't written at all.
 */

export type ProtoField = { num: number; type: "varint"; value: number } | { num: number; type: "string"; value: string };

function varint(n: bigint): number[] {
  // Negative int32 values are sign-extended to 64 bits, so they always take ten bytes.
  let v = n < 0n ? n + (1n << 64n) : n;
  const out: number[] = [];
  do {
    const low = Number(v & 0x7fn);
    v >>= 7n;
    out.push(v ? low | 0x80 : low);
  } while (v);
  return out;
}

export function encodeMessage(fields: ProtoField[]): Uint8Array {
  const out: number[] = [];
  for (const f of fields) {
    if (f.type === "varint") {
      if (f.value === 0) continue;
      out.push(...varint(BigInt(f.num << 3)), ...varint(BigInt(f.value)));
    } else {
      if (f.value === "") continue;
      const bytes = new TextEncoder().encode(f.value);
      out.push(...varint(BigInt((f.num << 3) | 2)), ...varint(BigInt(bytes.length)), ...bytes);
    }
  }
  return Uint8Array.from(out);
}

/** A gRPC message on the wire: a flag byte (0, not compressed), its length as four big-endian bytes, then the message. */
export function grpcFrame(message: Uint8Array): Uint8Array {
  const n = message.length;
  return Uint8Array.from([0, (n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff, ...message]);
}

export const hex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join(" ");
