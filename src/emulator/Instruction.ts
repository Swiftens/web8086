import type { CPU } from "./CPU";

export interface ExecutionContext {
  cpu: CPU;
  mnemonic: string;
  operands: string[];
  raw: string;
  sourceLine: number;
}

export interface IInstruction {
  mnemonic: string;
  /** Optional compile-time validation: minimum required operand count */
  minOperands?: number;
  /** Optional compile-time validation: maximum allowed operand count */
  maxOperands?: number;
  execute(ctx: ExecutionContext): void;
}

/** Helper to evaluate an operand (Register, Immediate Number, or [Memory Reference]) */
export class OperandEvaluator {
  /**
   * Resolves the 16-bit OFFSET of a memory expression like `[BX]`, `[0x100]`,
   * `[SI+2]`, `[BX+SI]`, or a named data variable (DB/DW label).
   * Does NOT include the segment base — used by LEA and address resolution.
   */
  public static resolveOffset(cpu: CPU, expr: string): number {
    let clean = expr.trim();
    if (clean.startsWith("[") && clean.endsWith("]")) {
      clean = clean.slice(1, -1).trim();
    }

    // Strip segment override prefix, e.g. ES:[DI]
    if (clean.includes(":")) {
      const parts = clean.split(":");
      clean = (parts[1] ?? "").trim();
    }

    // Handle expressions like BX+SI+4, BX+4, 0x100, myVar, etc.
    const tokens = clean.split("+").map((t) => t.trim());
    let offset = 0;

    for (const token of tokens) {
      if (!token) continue;
      if (cpu.registers.is16Bit(token)) {
        offset += cpu.registers.getByName(token);
      } else {
        const dataOffset = cpu.getDataLabelOffset(token);
        if (dataOffset !== undefined) {
          offset += dataOffset;
        } else {
          const constant = cpu.getConstant(token);
          offset +=
            constant !== undefined
              ? constant
              : OperandEvaluator.parseImmediate(token);
        }
      }
    }

    return offset & 0xffff;
  }

  /**
   * Resolves the effective physical address of a memory reference like `[BX]`,
   * `[0x100]`, `[SI+2]`, `[BX+SI]`, or a named data variable.
   */
  public static resolveMemoryAddress(cpu: CPU, expr: string): number {
    let clean = expr.trim();
    if (clean.startsWith("[") && clean.endsWith("]")) {
      clean = clean.slice(1, -1).trim();
    }

    // Default segment is DS (unless BP is used, then SS)
    let defaultSegment = cpu.registers.ds;
    if (clean.toUpperCase().includes("BP")) {
      defaultSegment = cpu.registers.ss;
    }

    // Segment override prefix check, e.g. ES:[DI]
    if (clean.includes(":")) {
      const parts = clean.split(":");
      const segName = (parts[0] ?? "").trim().toUpperCase();
      if (cpu.registers.isSegment(segName)) {
        defaultSegment = cpu.registers.getByName(segName);
      }
      clean = (parts[1] ?? "").trim();
    }

    const offset = OperandEvaluator.resolveOffset(cpu, clean);
    return (defaultSegment << 4) + offset;
  }

  /**
   * Parse numeric literals (Hex like 0x10, 10h, 0FFh; Binary like 1010b;
   * Octal like 17o; Decimal like 42 or 42d; Char like 'A')
   */
  public static parseImmediate(str: string): number {
    const s = str.trim();
    if (s.startsWith("0x") || s.startsWith("0X")) {
      return parseInt(s, 16) || 0;
    }
    if (s.endsWith("h") || s.endsWith("H")) {
      return parseInt(s.slice(0, -1), 16) || 0;
    }
    if (s.endsWith("b") || s.endsWith("B")) {
      return parseInt(s.slice(0, -1), 2) || 0;
    }
    if (s.endsWith("d") || s.endsWith("D")) {
      return parseInt(s.slice(0, -1), 10) || 0;
    }
    if (s.endsWith("o") || s.endsWith("O")) {
      return parseInt(s.slice(0, -1), 8) || 0;
    }
    if (s.startsWith("'") && s.endsWith("'") && s.length === 3) {
      return s.charCodeAt(1);
    }
    return parseInt(s, 10) || 0;
  }

  /**
   * True if the operand is a bare identifier naming a DB/DW data variable,
   * which implicitly references memory at that variable's offset.
   */
  public static isDataLabel(cpu: CPU, op: string): boolean {
    return cpu.getDataLabelOffset(op.trim()) !== undefined;
  }

  /**
   * Read operand value (Register, Memory `[...]`, named data variable, or Immediate)
   */
  public static getValue(
    cpu: CPU,
    operand: string,
    targetSizeIs16?: boolean,
  ): number {
    const op = operand.trim();
    if (op.startsWith("[") && op.endsWith("]")) {
      const physicalAddr = OperandEvaluator.resolveMemoryAddress(cpu, op);
      return targetSizeIs16
        ? cpu.memory.read16(physicalAddr)
        : cpu.memory.read8(physicalAddr);
    }

    if (cpu.registers.is8Bit(op) || cpu.registers.is16Bit(op)) {
      return cpu.registers.getByName(op);
    }

    // MASM indexed variable: buffer[bx+2], msg[1], etc.
    const indexedMatch = /^([A-Za-z_@$][A-Za-z0-9_@$]*)\[(.+)\]$/.exec(op);
    if (indexedMatch) {
      const name = indexedMatch[1] ?? "";
      const indexExpr = indexedMatch[2] ?? "";
      const base = cpu.getDataLabelOffset(name);
      if (base === undefined) {
        throw new Error(`Unknown variable '${name}' in '${op}'`);
      }
      const addr =
        (cpu.registers.ds << 4) +
        ((base + OperandEvaluator.resolveOffset(cpu, indexExpr)) & 0xffff);
      return targetSizeIs16 ? cpu.memory.read16(addr) : cpu.memory.read8(addr);
    }

    // OFFSET operator: MOV AX, OFFSET msg resolves to the address itself
    const offsetMatch = /^OFFSET\s+(.+)$/i.exec(op);
    if (offsetMatch) {
      const target = (offsetMatch[1] ?? "").trim();
      const addr = cpu.getOffsetOf(target);
      if (addr === undefined) {
        throw new Error(`OFFSET target '${target}' is not defined`);
      }
      return addr;
    }

    // Named data variable (e.g. MOV AL, myVar) reads memory at its offset
    if (OperandEvaluator.isDataLabel(cpu, op)) {
      const addr = (cpu.registers.ds << 4) + (cpu.getDataLabelOffset(op) ?? 0);
      return targetSizeIs16 ? cpu.memory.read16(addr) : cpu.memory.read8(addr);
    }

    // EQU constants, segment names, @DATA/@CODE built-ins
    const constant = cpu.getConstant(op);
    if (constant !== undefined) return constant;

    return OperandEvaluator.parseImmediate(op);
  }

  /**
   * Write value to destination (Register, Memory `[...]`, or named data variable)
   */
  public static setValue(
    cpu: CPU,
    dest: string,
    value: number,
    is16Bit: boolean,
  ): void {
    const op = dest.trim();
    if (op.startsWith("[") && op.endsWith("]")) {
      const physicalAddr = OperandEvaluator.resolveMemoryAddress(cpu, op);
      if (is16Bit) {
        cpu.memory.write16(physicalAddr, value & 0xffff);
      } else {
        cpu.memory.write8(physicalAddr, value & 0xff);
      }
      return;
    }

    if (cpu.registers.is8Bit(op) || cpu.registers.is16Bit(op)) {
      cpu.registers.setByName(op, is16Bit ? value & 0xffff : value & 0xff);
      return;
    }

    // MASM indexed variable: MOV buffer[bx+2], '$' etc.
    const indexedMatch = /^([A-Za-z_@$][A-Za-z0-9_@$]*)\[(.+)\]$/.exec(op);
    if (indexedMatch) {
      const name = indexedMatch[1] ?? "";
      const indexExpr = indexedMatch[2] ?? "";
      const base = cpu.getDataLabelOffset(name);
      if (base === undefined) {
        throw new Error(`Unknown variable '${name}' in '${op}'`);
      }
      const addr =
        (cpu.registers.ds << 4) +
        ((base + OperandEvaluator.resolveOffset(cpu, indexExpr)) & 0xffff);
      if (is16Bit) {
        cpu.memory.write16(addr, value & 0xffff);
      } else {
        cpu.memory.write8(addr, value & 0xff);
      }
      return;
    }

    // Named data variable (e.g. MOV myVar, AX) writes memory at its offset
    if (OperandEvaluator.isDataLabel(cpu, op)) {
      const addr = (cpu.registers.ds << 4) + (cpu.getDataLabelOffset(op) ?? 0);
      if (is16Bit) {
        cpu.memory.write16(addr, value & 0xffff);
      } else {
        cpu.memory.write8(addr, value & 0xff);
      }
      return;
    }

    throw new Error(`Invalid destination operand: ${dest}`);
  }
}
