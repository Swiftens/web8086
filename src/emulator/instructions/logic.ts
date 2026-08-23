import type { ExecutionContext, IInstruction } from "../Instruction";
import { OperandEvaluator } from "../Instruction";
import { Flags } from "../Flags";
import { resolveIs16Bit } from "./shared";

// ─── AND / OR / XOR / TEST ───────────────────────────────────────────────────

abstract class BinaryLogicInstruction implements IInstruction {
  public abstract mnemonic: string;
  public minOperands = 2;
  public maxOperands = 2;

  protected abstract combine(a: number, b: number): number;

  public execute(ctx: ExecutionContext): void {
    const [dest, src] = ctx.operands;
    if (!dest || !src) throw new Error(`${this.mnemonic} requires 2 operands`);

    const is16Bit = resolveIs16Bit(ctx.cpu, dest, src);
    const v1 = OperandEvaluator.getValue(ctx.cpu, dest, is16Bit);
    const v2 = OperandEvaluator.getValue(ctx.cpu, src, is16Bit);
    const result = this.combine(v1, v2) & (is16Bit ? 0xffff : 0xff);

    // TEST behaves like AND but discards the result
    if (this.mnemonic !== "TEST") {
      OperandEvaluator.setValue(ctx.cpu, dest, result, is16Bit);
    }
    ctx.cpu.flags.updateLogicFlags(result, is16Bit);
  }
}

export class AndInstruction extends BinaryLogicInstruction {
  public mnemonic = "AND";
  protected combine(a: number, b: number): number {
    return a & b;
  }
}

export class OrInstruction extends BinaryLogicInstruction {
  public mnemonic = "OR";
  protected combine(a: number, b: number): number {
    return a | b;
  }
}

export class XorInstruction extends BinaryLogicInstruction {
  public mnemonic = "XOR";
  protected combine(a: number, b: number): number {
    return a ^ b;
  }
}

export class TestInstruction extends BinaryLogicInstruction {
  public mnemonic = "TEST";
  protected combine(a: number, b: number): number {
    return a & b;
  }
}

// ─── NOT (no flags affected) ─────────────────────────────────────────────────

export class NotInstruction implements IInstruction {
  public mnemonic = "NOT";
  public minOperands = 1;
  public maxOperands = 1;

  public execute(ctx: ExecutionContext): void {
    const [dest] = ctx.operands;
    if (!dest) throw new Error("NOT requires 1 operand: NOT dest");

    const is16Bit = resolveIs16Bit(ctx.cpu, dest);
    const v = OperandEvaluator.getValue(ctx.cpu, dest, is16Bit);
    const mask = is16Bit ? 0xffff : 0xff;
    OperandEvaluator.setValue(ctx.cpu, dest, ~v & mask, is16Bit);
  }
}

// ─── Shifts & Rotates ────────────────────────────────────────────────────────

/** Resolve shift/rotate count: immediate or CL register */
function resolveCount(cpu: ExecutionContext["cpu"], countOp?: string): number {
  if (!countOp) return 1;
  const c = countOp.trim().toUpperCase();
  if (c === "CL") return cpu.registers.cl;
  return OperandEvaluator.parseImmediate(c);
}

abstract class ShiftRotateInstruction implements IInstruction {
  public abstract mnemonic: string;
  public minOperands = 1;
  public maxOperands = 2;

  /** Whether this instruction updates ZF/SF/PF (shifts yes, rotates no) */
  protected affectsSZP = true;

  /** Perform one shift/rotate step; returns new value, updates state.cf */
  protected abstract step(
    val: number,
    mask: number,
    signMask: number,
    state: { cf: boolean },
  ): number;

  /** Overflow rule for single-bit operations */
  protected abstract overflowOf(
    original: number,
    result: number,
    signMask: number,
    cf: boolean,
  ): boolean;

  public execute(ctx: ExecutionContext): void {
    const [dest, countOp] = ctx.operands;
    if (!dest) throw new Error(`${this.mnemonic} requires 1-2 operands`);

    const is16Bit = resolveIs16Bit(ctx.cpu, dest);
    const mask = is16Bit ? 0xffff : 0xff;
    const signMask = is16Bit ? 0x8000 : 0x80;
    let val = OperandEvaluator.getValue(ctx.cpu, dest, is16Bit);
    const original = val;
    const count = resolveCount(ctx.cpu, countOp);

    // Count of 0 leaves both value and flags untouched
    if (count === 0) return;

    const state = { cf: ctx.cpu.flags.CF };
    for (let i = 0; i < count; i++) {
      val = this.step(val, mask, signMask, state);
    }

    OperandEvaluator.setValue(ctx.cpu, dest, val, is16Bit);
    ctx.cpu.flags.CF = state.cf;

    // OF is only defined for single-bit operations
    if (count === 1) {
      ctx.cpu.flags.OF = this.overflowOf(original, val, signMask, state.cf);
    }

    if (this.affectsSZP) {
      ctx.cpu.flags.ZF = val === 0;
      ctx.cpu.flags.SF = (val & signMask) !== 0;
      ctx.cpu.flags.PF = Flags.calculateParity(val & 0xff);
    }
  }
}

/** MSB of the current operand width */
function msbMask(mask: number): number {
  return mask ^ (mask >> 1);
}

// SHL / SAL — shift left
abstract class ShlBase extends ShiftRotateInstruction {
  protected step(
    val: number,
    mask: number,
    _signMask: number,
    state: { cf: boolean },
  ): number {
    state.cf = (val & msbMask(mask)) !== 0;
    return (val << 1) & mask;
  }
  protected overflowOf(
    _original: number,
    result: number,
    signMask: number,
    cf: boolean,
  ): boolean {
    return ((result & signMask) !== 0) !== cf;
  }
}

export class ShlInstruction extends ShlBase {
  public mnemonic = "SHL";
}
export class SalInstruction extends ShlBase {
  public mnemonic = "SAL";
}

// SHR — logical shift right
export class ShrInstruction extends ShiftRotateInstruction {
  public mnemonic = "SHR";
  protected step(
    val: number,
    _mask: number,
    _signMask: number,
    state: { cf: boolean },
  ): number {
    state.cf = (val & 1) !== 0;
    return val >>> 1;
  }
  protected overflowOf(
    original: number,
    _result: number,
    signMask: number,
  ): boolean {
    // OF = MSB of the ORIGINAL operand
    return (original & signMask) !== 0;
  }
}

// SAR — arithmetic shift right (sign preserved)
export class SarInstruction extends ShiftRotateInstruction {
  public mnemonic = "SAR";
  protected step(
    val: number,
    _mask: number,
    signMask: number,
    state: { cf: boolean },
  ): number {
    state.cf = (val & 1) !== 0;
    let result = val >> 1;
    if ((val & signMask) !== 0) result |= signMask;
    return result;
  }
  protected overflowOf(): boolean {
    return false; // SAR never overflows
  }
}

// ROL — rotate left
export class RolInstruction extends ShiftRotateInstruction {
  public mnemonic = "ROL";
  protected affectsSZP = false;
  protected step(
    val: number,
    mask: number,
    _signMask: number,
    state: { cf: boolean },
  ): number {
    const msb = (val & msbMask(mask)) !== 0;
    state.cf = msb;
    return ((val << 1) & mask) | (msb ? 1 : 0);
  }
  protected overflowOf(
    _original: number,
    result: number,
    signMask: number,
    cf: boolean,
  ): boolean {
    return ((result & signMask) !== 0) !== cf;
  }
}

// ROR — rotate right
export class RorInstruction extends ShiftRotateInstruction {
  public mnemonic = "ROR";
  protected affectsSZP = false;
  protected step(
    val: number,
    mask: number,
    _signMask: number,
    state: { cf: boolean },
  ): number {
    const lsb = (val & 1) !== 0;
    state.cf = lsb;
    return ((val >>> 1) | (lsb ? msbMask(mask) : 0)) & mask;
  }
  protected overflowOf(
    _original: number,
    result: number,
    signMask: number,
  ): boolean {
    // OF = XOR of the two most significant bits of the result
    return ((result & signMask) !== 0) !== ((result & (signMask >> 1)) !== 0);
  }
}

// RCL — rotate left through carry
export class RclInstruction extends ShiftRotateInstruction {
  public mnemonic = "RCL";
  protected affectsSZP = false;
  protected step(
    val: number,
    mask: number,
    _signMask: number,
    state: { cf: boolean },
  ): number {
    const oldCf = state.cf ? 1 : 0;
    state.cf = (val & msbMask(mask)) !== 0;
    return ((val << 1) & mask) | oldCf;
  }
  protected overflowOf(
    _original: number,
    result: number,
    signMask: number,
    cf: boolean,
  ): boolean {
    return ((result & signMask) !== 0) !== cf;
  }
}

// RCR — rotate right through carry
export class RcrInstruction extends ShiftRotateInstruction {
  public mnemonic = "RCR";
  protected affectsSZP = false;
  protected step(
    val: number,
    mask: number,
    _signMask: number,
    state: { cf: boolean },
  ): number {
    const lsb = (val & 1) !== 0;
    const oldCf = state.cf ? 1 : 0;
    state.cf = lsb;
    return ((val >>> 1) | (oldCf ? msbMask(mask) : 0)) & mask;
  }
  protected overflowOf(
    _original: number,
    result: number,
    signMask: number,
  ): boolean {
    return ((result & signMask) !== 0) !== ((result & (signMask >> 1)) !== 0);
  }
}
