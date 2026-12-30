/*
 * Binary file of the body: length of its header, header in JSON, then typed
 * arrays, each from a multiple of 4 bytes
 */

const KINDS = {
  f32: Float32Array,
  i16: Int16Array,
  u16: Uint16Array,
  u32: Uint32Array,
  u8: Uint8Array,
  i8: Int8Array,
};
type Kind = keyof typeof KINDS;
export type Packed = InstanceType<(typeof KINDS)[Kind]>;

interface Header {
  meta: unknown;
  arrays: Record<string, [kind: Kind, start: number, length: number]>;
}

export function pack(
  meta: unknown,
  arrays: Record<string, Packed>,
): Uint8Array {
  let start = 0;
  const header: Header = { meta, arrays: {} };
  for (const [name, array] of Object.entries(arrays)) {
    const kind = (Object.keys(KINDS) as Kind[]).find(
      (k) => array instanceof KINDS[k],
    )!;
    header.arrays[name] = [kind, start, array.length];
    start += Math.ceil(array.byteLength / 4) * 4;
  }
  let text = JSON.stringify(header);
  text += " ".repeat((4 - (new TextEncoder().encode(text).length % 4)) % 4);
  const head = new TextEncoder().encode(text);
  const out = new Uint8Array(4 + head.length + start);
  new DataView(out.buffer).setUint32(0, head.length, true);
  out.set(head, 4);
  for (const [name, array] of Object.entries(arrays)) {
    out.set(
      new Uint8Array(array.buffer, array.byteOffset, array.byteLength),
      4 + head.length + header.arrays[name][1],
    );
  }
  return out;
}

export function unpack<Meta, Arrays>(
  buffer: ArrayBuffer,
): { meta: Meta; arrays: Arrays } {
  const size = new DataView(buffer).getUint32(0, true);
  const text = new TextDecoder().decode(new Uint8Array(buffer, 4, size));
  const header = JSON.parse(text) as Header;
  const arrays = Object.fromEntries(
    Object.entries(header.arrays).map(([name, [kind, start, length]]) => [
      name,
      new KINDS[kind](buffer, 4 + size + start, length),
    ]),
  );
  return { meta: header.meta as Meta, arrays: arrays as Arrays };
}
