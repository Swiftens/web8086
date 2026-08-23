/** Bit positions of each flag within the 16-bit flags register */
export const FlagBit = {
  CF: 0, // Carry flag
  PF: 2, // Parity flag
  AF: 4, // Auxiliary carry flag
  ZF: 6, // Zero flag
  SF: 7, // Sign flag
  TF: 8, // Trap flag
  IF: 9, // Interrupt enable flag
  DF: 10, // Direction flag
  OF: 11, // Overflow flag
} as const;

export class Flags {
  private _value: number = 0x0202; // Bit 9 (IF) and Bit 1 default to 1 in 8086

  constructor(initialValue: number = 0x0202) {
    this._value = initialValue & 0xffff;
  }

  public get raw(): number {
    return this._value;
  }

  public set raw(val: number) {
    this._value = val & 0xffff;
  }

  public get CF(): boolean {
    return (this._value & (1 << FlagBit.CF)) !== 0;
  }
  public set CF(val: boolean) {
    this.setBit(FlagBit.CF, val);
  }

  public get PF(): boolean {
    return (this._value & (1 << FlagBit.PF)) !== 0;
  }
  public set PF(val: boolean) {
    this.setBit(FlagBit.PF, val);
  }

  public get AF(): boolean {
    return (this._value & (1 << FlagBit.AF)) !== 0;
  }
  public set AF(val: boolean) {
    this.setBit(FlagBit.AF, val);
  }

  public get ZF(): boolean {
    return (this._value & (1 << FlagBit.ZF)) !== 0;
  }
  public set ZF(val: boolean) {
    this.setBit(FlagBit.ZF, val);
  }

  public get SF(): boolean {
    return (this._value & (1 << FlagBit.SF)) !== 0;
  }
  public set SF(val: boolean) {
    this.setBit(FlagBit.SF, val);
  }

  public get TF(): boolean {
    return (this._value & (1 << FlagBit.TF)) !== 0;
  }
  public set TF(val: boolean) {
    this.setBit(FlagBit.TF, val);
  }

  public get IF(): boolean {
    return (this._value & (1 << FlagBit.IF)) !== 0;
  }
  public set IF(val: boolean) {
    this.setBit(FlagBit.IF, val);
  }

  public get DF(): boolean {
    return (this._value & (1 << FlagBit.DF)) !== 0;
  }
  public set DF(val: boolean) {
    this.setBit(FlagBit.DF, val);
  }

  public get OF(): boolean {
    return (this._value & (1 << FlagBit.OF)) !== 0;
  }
  public set OF(val: boolean) {
    this.setBit(FlagBit.OF, val);
  }

  private setBit(bit: number, val: boolean): void {
    if (val) {
      this._value |= 1 << bit;
    } else {
      this._value &= ~(1 << bit);
    }
  }

  public reset(): void {
    this._value = 0x0202;
  }

  /**
   * Core addition used by ADD/ADC (and INC via carryIn=0).
   * Sets ZF, SF, PF, AF, OF. Returns the masked result and the carry-out so
   * callers decide whether to assign CF (INC/DEC must preserve CF per spec).
   *
   * @param a       Destination operand value
   * @param b       Source operand value
   * @param carryIn 1 to include an incoming carry (ADC), otherwise 0
   */
  public computeAdd(
    a: number,
    b: number,
    carryIn: number,
    is16Bit: boolean,
  ): { result: number; cf: boolean } {
    const mask = is16Bit ? 0xffff : 0xff;
    const signMask = is16Bit ? 0x8000 : 0x80;
    const raw = a + b + carryIn;
    const val = raw & mask;

    this.ZF = val === 0;
    this.SF = (val & signMask) !== 0;
    this.PF = Flags.calculateParity(val & 0xff);

    // AF: carry out of bit 3 into bit 4 (exact nibble-level computation)
    this.AF = (a & 0xf) + (b & 0xf) + carryIn > 0xf;

    // OF: signed overflow — operand signs equal but result sign differs
    this.OF = (~(a ^ b) & (a ^ val) & signMask) !== 0;

    return { result: val, cf: raw > mask };
  }

  /**
   * Core subtraction used by SUB/SBB/CMP/NEG (and DEC via borrowIn=0).
   * Sets ZF, SF, PF, AF, OF. Returns the masked result and the borrow-out so
   * callers decide whether to assign CF (DEC must preserve CF per spec).
   *
   * @param a         Destination operand value
   * @param b         Source operand value
   * @param borrowIn  1 to include an incoming borrow (SBB), otherwise 0
   */
  public computeSub(
    a: number,
    b: number,
    borrowIn: number,
    is16Bit: boolean,
  ): { result: number; cf: boolean } {
    const mask = is16Bit ? 0xffff : 0xff;
    const signMask = is16Bit ? 0x8000 : 0x80;
    const raw = a - b - borrowIn;
    const val = raw & mask;

    this.ZF = val === 0;
    this.SF = (val & signMask) !== 0;
    this.PF = Flags.calculateParity(val & 0xff);

    // AF: borrow out of bit 3 (exact nibble-level computation)
    this.AF = (a & 0xf) - (b & 0xf) - borrowIn < 0;

    // OF: signed overflow — operand signs differ but result sign differs from a
    this.OF = ((a ^ b) & (a ^ val) & signMask) !== 0;

    return { result: val, cf: raw < 0 };
  }

  /**
   * Update flags for logic operations (AND/OR/XOR/TEST):
   * CF = 0, OF = 0, ZF/SF/PF from result. AF is undefined (left unchanged).
   */
  public updateLogicFlags(result: number, is16Bit: boolean): void {
    const mask = is16Bit ? 0xffff : 0xff;
    const signMask = is16Bit ? 0x8000 : 0x80;
    const val = result & mask;

    this.CF = false;
    this.OF = false;
    this.ZF = val === 0;
    this.SF = (val & signMask) !== 0;
    this.PF = Flags.calculateParity(val & 0xff);
  }

  /** Calculate Parity Flag (even number of 1-bits in low 8 bits) */
  public static calculateParity(val8: number): boolean {
    let count = 0;
    let v = val8 & 0xff;
    while (v > 0) {
      if (v & 1) count++;
      v >>= 1;
    }
    return count % 2 === 0;
  }
}
