import type { ExecutionContext, IInstruction } from "../Instruction";
import { OperandEvaluator } from "../Instruction";
import { resolveIs16Bit, isMemoryOperand, toSigned } from "./shared";

// ─── MOV ─────────────────────────────────────────────────────────────────────

export class MovInstruction implements IInstruction {
  public mnemonic = "MOV";
  public minOperands = 2;
  public maxOperands = 2;

  public execute(ctx: ExecutionContext): void {
    const [dest, src] = ctx.operands;
    if (!dest || !src)
      throw new Error("MOV requires 2 operands: MOV dest, src");

    const d = dest.trim().toUpperCase();
    const s = src.trim().toUpperCase();

    // CS can only be a source operand
    if (d === "CS") throw new Error("CS cannot be a destination operand");

    // Segment register moves are always 16-bit
    if (ctx.cpu.registers.isSegment(d) || ctx.cpu.registers.isSegment(s)) {
      if (isMemoryOperand(src)) {
        const addr = OperandEvaluator.resolveMemoryAddress(ctx.cpu, src);
        ctx.cpu.registers.setByName(d, ctx.cpu.memory.read16(addr));
      } else if (isMemoryOperand(dest)) {
        const addr = OperandEvaluator.resolveMemoryAddress(ctx.cpu, dest);
        ctx.cpu.memory.write16(addr, ctx.cpu.registers.getByName(s));
      } else {
        ctx.cpu.registers.setByName(d, ctx.cpu.registers.getByName(s));
      }
      return;
    }

    const is16Bit = resolveIs16Bit(ctx.cpu, dest, src);
    const val = OperandEvaluator.getValue(ctx.cpu, src, is16Bit);
    OperandEvaluator.setValue(ctx.cpu, dest, val, is16Bit);
  }
}

// ─── XCHG ────────────────────────────────────────────────────────────────────

export class XchgInstruction implements IInstruction {
  public mnemonic = "XCHG";
  public minOperands = 2;
  public maxOperands = 2;

  public execute(ctx: ExecutionContext): void {
    const [op1, op2] = ctx.operands;
    if (!op1 || !op2)
      throw new Error("XCHG requires 2 operands: XCHG op1, op2");

    const is16Bit = resolveIs16Bit(ctx.cpu, op1, op2);
    const v1 = OperandEvaluator.getValue(ctx.cpu, op1, is16Bit);
    const v2 = OperandEvaluator.getValue(ctx.cpu, op2, is16Bit);
    OperandEvaluator.setValue(ctx.cpu, op1, v2, is16Bit);
    OperandEvaluator.setValue(ctx.cpu, op2, v1, is16Bit);
  }
}

// ─── LEA ─────────────────────────────────────────────────────────────────────

export class LeaInstruction implements IInstruction {
  public mnemonic = "LEA";
  public minOperands = 2;
  public maxOperands = 2;

  public execute(ctx: ExecutionContext): void {
    const [dest, src] = ctx.operands;
    if (!dest || !src)
      throw new Error("LEA requires 2 operands: LEA reg16, mem");

    const d = dest.trim().toUpperCase();
    if (!ctx.cpu.registers.is16Bit(d))
      throw new Error("LEA destination must be a 16-bit register");

    // LEA loads the OFFSET of the memory expression (no segment base,
    // brackets optional for named variables)
    const offset = OperandEvaluator.resolveOffset(ctx.cpu, src);
    ctx.cpu.registers.setByName(d, offset);
  }
}

// ─── LDS / LES ───────────────────────────────────────────────────────────────

abstract class LoadPointerInstruction implements IInstruction {
  public abstract mnemonic: string;
  public minOperands = 2;
  public maxOperands = 2;

  public execute(ctx: ExecutionContext): void {
    const [reg, mem] = ctx.operands;
    if (!reg || !mem)
      throw new Error(`${this.mnemonic} requires: ${this.mnemonic} reg16, mem`);

    const r = reg.trim().toUpperCase();
    if (!ctx.cpu.registers.is16Bit(r))
      throw new Error(`${this.mnemonic} destination must be a 16-bit register`);
    if (!isMemoryOperand(mem))
      throw new Error(`${this.mnemonic} source must be a memory reference`);

    const addr = OperandEvaluator.resolveMemoryAddress(ctx.cpu, mem);
    ctx.cpu.registers.setByName(r, ctx.cpu.memory.read16(addr));
    const segValue = ctx.cpu.memory.read16(addr + 2);
    if (this.mnemonic === "LDS") {
      ctx.cpu.registers.ds = segValue;
    } else {
      ctx.cpu.registers.es = segValue;
    }
  }
}

export class LdsInstruction extends LoadPointerInstruction {
  public mnemonic = "LDS";
}

export class LesInstruction extends LoadPointerInstruction {
  public mnemonic = "LES";
}

// ─── XLATB ───────────────────────────────────────────────────────────────────

export class XlatbInstruction implements IInstruction {
  public mnemonic = "XLATB";
  public minOperands = 0;
  public maxOperands = 0;

  public execute(ctx: ExecutionContext): void {
    // AL = DS:[BX + AL]
    const offset = (ctx.cpu.registers.bx + ctx.cpu.registers.al) & 0xffff;
    const addr = (ctx.cpu.registers.ds << 4) + offset;
    ctx.cpu.registers.al = ctx.cpu.memory.read8(addr);
  }
}

// ─── IN / OUT ────────────────────────────────────────────────────────────────

/** Resolve the port number: immediate or DX register */
function resolvePort(cpu: ExecutionContext["cpu"], portOp: string): number {
  const p = portOp.trim().toUpperCase();
  if (p === "DX") return cpu.registers.dx & 0xffff;
  return OperandEvaluator.parseImmediate(p) & 0xffff;
}

export class InInstruction implements IInstruction {
  public mnemonic = "IN";
  public minOperands = 2;
  public maxOperands = 2;

  public execute(ctx: ExecutionContext): void {
    const [dest, port] = ctx.operands;
    if (!dest || !port)
      throw new Error("IN requires 2 operands: IN AL/AX, port");

    const d = dest.trim().toUpperCase();
    if (d !== "AL" && d !== "AX")
      throw new Error("IN destination must be AL or AX");

    const is16Bit = d === "AX";
    const value = ctx.cpu.readPort(resolvePort(ctx.cpu, port), is16Bit);
    ctx.cpu.registers.setByName(d, value);
  }
}

export class OutInstruction implements IInstruction {
  public mnemonic = "OUT";
  public minOperands = 2;
  public maxOperands = 2;

  public execute(ctx: ExecutionContext): void {
    const [port, src] = ctx.operands;
    if (!port || !src)
      throw new Error("OUT requires 2 operands: OUT port, AL/AX");

    const s = src.trim().toUpperCase();
    if (s !== "AL" && s !== "AX")
      throw new Error("OUT source must be AL or AX");

    const is16Bit = s === "AX";
    ctx.cpu.writePort(
      resolvePort(ctx.cpu, port),
      ctx.cpu.registers.getByName(s),
      is16Bit,
    );
  }
}

// ─── CBW / CWD ───────────────────────────────────────────────────────────────

export class CbwInstruction implements IInstruction {
  public mnemonic = "CBW";
  public minOperands = 0;
  public maxOperands = 0;

  public execute(ctx: ExecutionContext): void {
    // Sign-extend AL into AX
    ctx.cpu.registers.ax = toSigned(ctx.cpu.registers.al, false) & 0xffff;
  }
}

export class CwdInstruction implements IInstruction {
  public mnemonic = "CWD";
  public minOperands = 0;
  public maxOperands = 0;

  public execute(ctx: ExecutionContext): void {
    // Sign-extend AX into DX:AX
    ctx.cpu.registers.dx =
      toSigned(ctx.cpu.registers.ax, true) < 0 ? 0xffff : 0x0000;
  }
}
