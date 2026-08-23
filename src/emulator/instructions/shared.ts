import type { CPU } from "../CPU";
import { Memory } from "../Memory";
import { OperandEvaluator } from "../Instruction";

/**
 * Determine whether an operation is 16-bit based on its operands.
 * 16-bit if any operand is a 16-bit register/segment; 8-bit if an operand is
 * an 8-bit register; memory/immediate-only operations default to 16-bit
 * (emu8086-style assumption).
 */
/** Strip a MASM index suffix: "arr[bx+1]" -> "arr" */
function baseIdentifier(op: string): string {
  const bracket = op.indexOf("[");
  return (bracket === -1 ? op : op.substring(0, bracket)).trim();
}

export function resolveIs16Bit(cpu: CPU, dest: string, src?: string): boolean {
  if (cpu.registers.is16Bit(dest)) return true;
  if (cpu.registers.is8Bit(dest)) return false;
  if (src !== undefined) {
    const s = src.trim();
    if (cpu.registers.is16Bit(s)) return true;
    if (cpu.registers.is8Bit(s)) return false;
  }
  // Named DB/DW variables carry their declared size (index suffix stripped)
  const destSize = cpu.getDataLabelSize(baseIdentifier(dest));
  if (destSize !== undefined) return destSize >= 2;
  if (src !== undefined) {
    const srcSize = cpu.getDataLabelSize(baseIdentifier(src));
    if (srcSize !== undefined) return srcSize >= 2;
  }
  return true;
}

/** Interpret an unsigned value as signed (two's complement) */
export function toSigned(value: number, is16Bit: boolean): number {
  return is16Bit
    ? ((value & 0xffff) << 16) >> 16
    : ((value & 0xff) << 24) >> 24;
}

/** True for `[...]` bracketed memory operands */
export function isMemoryOperand(op: string): boolean {
  const t = op.trim();
  return t.startsWith("[") && t.endsWith("]");
}

/**
 * Push a 16-bit word onto the stack (SS:SP, decrements SP first).
 * Returns nothing; updates SP.
 */
export function push16(cpu: CPU, value: number): void {
  cpu.registers.sp = (cpu.registers.sp - 2) & 0xffff;
  const addr = Memory.resolveAddress(cpu.registers.ss, cpu.registers.sp);
  cpu.memory.write16(addr, value & 0xffff);
}

/** Pop a 16-bit word off the stack (SS:SP, increments SP after read). */
export function pop16(cpu: CPU): number {
  const addr = Memory.resolveAddress(cpu.registers.ss, cpu.registers.sp);
  const value = cpu.memory.read16(addr);
  cpu.registers.sp = (cpu.registers.sp + 2) & 0xffff;
  return value;
}

/**
 * Resolve a source operand that may be register, memory `[...]`, named data
 * variable, or immediate — as a 16-bit stack/pointer-sized value.
 */
export function readWordOperand(cpu: CPU, op: string): number {
  const t = op.trim();
  if (isMemoryOperand(t)) {
    return cpu.memory.read16(OperandEvaluator.resolveMemoryAddress(cpu, t));
  }
  if (cpu.registers.is16Bit(t)) {
    return cpu.registers.getByName(t);
  }
  if (OperandEvaluator.isDataLabel(cpu, t)) {
    const addr = (cpu.registers.ds << 4) + (cpu.getDataLabelOffset(t) ?? 0);
    return cpu.memory.read16(addr);
  }
  return OperandEvaluator.parseImmediate(t);
}

/**
 * Write a 16-bit value to a destination that may be register, memory `[...]`,
 * or named data variable.
 */
export function writeWordOperand(cpu: CPU, dest: string, value: number): void {
  const t = dest.trim();
  if (isMemoryOperand(t)) {
    cpu.memory.write16(
      OperandEvaluator.resolveMemoryAddress(cpu, t),
      value & 0xffff,
    );
    return;
  }
  if (cpu.registers.is16Bit(t)) {
    cpu.registers.setByName(t, value & 0xffff);
    return;
  }
  if (OperandEvaluator.isDataLabel(cpu, t)) {
    const addr = (cpu.registers.ds << 4) + (cpu.getDataLabelOffset(t) ?? 0);
    cpu.memory.write16(addr, value & 0xffff);
    return;
  }
  throw new Error(`Invalid destination operand: ${dest}`);
}
