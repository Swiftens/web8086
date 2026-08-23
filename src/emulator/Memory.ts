export class Memory {
  public static readonly SIZE = 1024 * 1024; // 1 MB (0x100000)
  private buffer: Uint8Array;
  private _modifiedAddresses: Set<number> = new Set();

  constructor() {
    this.buffer = new Uint8Array(Memory.SIZE);
  }

  /** Calculate 20-bit physical address from segment and offset */
  public static resolveAddress(segment: number, offset: number): number {
    return ((segment << 4) + offset) & 0xfffff;
  }

  public read8(addr: number): number {
    const physical = addr & 0xfffff;
    return this.buffer[physical] ?? 0;
  }

  public write8(addr: number, value: number): void {
    const physical = addr & 0xfffff;
    this.buffer[physical] = value & 0xff;
    this._modifiedAddresses.add(physical);
  }

  public isModified(addr: number): boolean {
    return this._modifiedAddresses.has(addr & 0xfffff);
  }

  public clearModified(): void {
    this._modifiedAddresses.clear();
  }

  public get modifiedAddresses(): Set<number> {
    return this._modifiedAddresses;
  }

  /** Read 16-bit word (Little Endian) */
  public read16(addr: number): number {
    const lo = this.read8(addr);
    const hi = this.read8(addr + 1);
    return (hi << 8) | lo;
  }

  /** Write 16-bit word (Little Endian) */
  public write16(addr: number, value: number): void {
    this.write8(addr, value & 0xff);
    this.write8(addr + 1, (value >> 8) & 0xff);
  }

  /** Read 8-bit value using Segment:Offset */
  public readSegmentOffset8(segment: number, offset: number): number {
    return this.read8(Memory.resolveAddress(segment, offset));
  }

  /** Write 8-bit value using Segment:Offset */
  public writeSegmentOffset8(segment: number, offset: number, value: number): void {
    this.write8(Memory.resolveAddress(segment, offset), value);
  }

  /** Read 16-bit value using Segment:Offset */
  public readSegmentOffset16(segment: number, offset: number): number {
    return this.read16(Memory.resolveAddress(segment, offset));
  }

  /** Write 16-bit value using Segment:Offset */
  public writeSegmentOffset16(segment: number, offset: number, value: number): void {
    this.write16(Memory.resolveAddress(segment, offset), value);
  }

  /** Load a chunk of bytes at a specific physical address */
  public load(addr: number, data: Uint8Array | number[]): void {
    const physical = addr & 0xfffff;
    for (let i = 0; i < data.length; i++) {
      const target = (physical + i) & 0xfffff;
      const byte = data[i];
      if (byte !== undefined) {
        this.buffer[target] = byte & 0xff;
      }
    }
  }

  /** Get a slice of bytes from memory */
  public getBytes(start: number, length: number): Uint8Array {
    const result = new Uint8Array(length);
    for (let i = 0; i < length; i++) {
      const physical = (start + i) & 0xfffff;
      result[i] = this.buffer[physical] ?? 0;
    }
    return result;
  }

  /** Get direct underlying buffer (read-only use) */
  public get rawBuffer(): Uint8Array {
    return this.buffer;
  }

  public clear(): void {
    this.buffer.fill(0);
  }
}
