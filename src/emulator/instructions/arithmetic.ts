import type { ExecutionContext, IInstruction } from "../Instruction";
import { OperandEvaluator } from "../Instruction";
import { resolveIs16Bit, toSigned } from "./shared";

// ─── ADD / ADC ───────────────────────────────────────────────────────────────

export class AddInstruction implements IInstruction {
  public mnemonic = "ADD";
  public minOperands = 2;
  public maxOperands = 2;

  public execute(ctx: ExecutionContext): void {
    const [dest, src] = ctx.operands;
    if (!dest || !src)
      throw new Error("ADD requires 2 operands: ADD dest, src");

    const is16Bit = resolveIs16Bit(ctx.cpu, dest, src);
    const v1 = OperandEvaluator.getValue(ctx.cpu, dest, is16Bit);
    const v2 = OperandEvaluator.getValue(ctx.cpu, src, is16Bit);
    const { result, cf } = ctx.cpu.flags.computeAdd(v1, v2, 0, is16Bit);

    OperandEvaluator.setValue(ctx.cpu, dest, result, is16Bit);
    ctx.cpu.flags.CF = cf;
  }
}

export class AdcInstruction implements IInstruction {
  public mnemonic = "ADC";
  public minOperands = 2;
  public maxOperands = 2;

  public execute(ctx: ExecutionContext): void {
    const [dest, src] = ctx.operands;
    if (!dest || !src)
      throw new Error("ADC requires 2 operands: ADC dest, src");

    const is16Bit = resolveIs16Bit(ctx.cpu, dest, src);
    const v1 = OperandEvaluator.getValue(ctx.cpu, dest, is16Bit);
    const v2 = OperandEvaluator.getValue(ctx.cpu, src, is16Bit);
    const carryIn = ctx.cpu.flags.CF ? 1 : 0;
    const { result, cf } = ctx.cpu.flags.computeAdd(v1, v2, carryIn, is16Bit);

    OperandEvaluator.setValue(ctx.cpu, dest, result, is16Bit);
    ctx.cpu.flags.CF = cf;
  }
}

// ─── SUB / SBB / CMP ─────────────────────────────────────────────────────────

export class SubInstruction implements IInstruction {
  public mnemonic = "SUB";
  public minOperands = 2;
  public maxOperands = 2;

  public execute(ctx: ExecutionContext): void {
    const [dest, src] = ctx.operands;
    if (!dest || !src)
      throw new Error("SUB requires 2 operands: SUB dest, src");

    const is16Bit = resolveIs16Bit(ctx.cpu, dest, src);
    const v1 = OperandEvaluator.getValue(ctx.cpu, dest, is16Bit);
    const v2 = OperandEvaluator.getValue(ctx.cpu, src, is16Bit);
    const { result, cf } = ctx.cpu.flags.computeSub(v1, v2, 0, is16Bit);

    OperandEvaluator.setValue(ctx.cpu, dest, result, is16Bit);
    ctx.cpu.flags.CF = cf;
  }
}

export class SbbInstruction implements IInstruction {
  public mnemonic = "SBB";
  public minOperands = 2;
  public maxOperands = 2;

  public execute(ctx: ExecutionContext): void {
    const [dest, src] = ctx.operands;
    if (!dest || !src)
      throw new Error("SBB requires 2 operands: SBB dest, src");

    const is16Bit = resolveIs16Bit(ctx.cpu, dest, src);
    const v1 = OperandEvaluator.getValue(ctx.cpu, dest, is16Bit);
    const v2 = OperandEvaluator.getValue(ctx.cpu, src, is16Bit);
    const borrowIn = ctx.cpu.flags.CF ? 1 : 0;
    const { result, cf } = ctx.cpu.flags.computeSub(v1, v2, borrowIn, is16Bit);

    OperandEvaluator.setValue(ctx.cpu, dest, result, is16Bit);
    ctx.cpu.flags.CF = cf;
  }
}

export class CmpInstruction implements IInstruction {
  public mnemonic = "CMP";
  public minOperands = 2;
  public maxOperands = 2;

  public execute(ctx: ExecutionContext): void {
    const [dest, src] = ctx.operands;
    if (!dest || !src)
      throw new Error("CMP requires 2 operands: CMP dest, src");

    const is16Bit = resolveIs16Bit(ctx.cpu, dest, src);
    const v1 = OperandEvaluator.getValue(ctx.cpu, dest, is16Bit);
    const v2 = OperandEvaluator.getValue(ctx.cpu, src, is16Bit);
    const { cf } = ctx.cpu.flags.computeSub(v1, v2, 0, is16Bit);

    // Result is discarded; only flags are set
    ctx.cpu.flags.CF = cf;
  }
}

// ─── INC / DEC (preserve CF per 8086 spec) ───────────────────────────────────

export class IncInstruction implements IInstruction {
  public mnemonic = "INC";
  public minOperands = 1;
  public maxOperands = 1;

  public execute(ctx: ExecutionContext): void {
    const [dest] = ctx.operands;
    if (!dest) throw new Error("INC requires 1 operand: INC dest");

    const is16Bit = resolveIs16Bit(ctx.cpu, dest);
    const v = OperandEvaluator.getValue(ctx.cpu, dest, is16Bit);
    const { result } = ctx.cpu.flags.computeAdd(v, 1, 0, is16Bit);
    // CF returned by computeAdd is intentionally ignored
    OperandEvaluator.setValue(ctx.cpu, dest, result, is16Bit);
  }
}

export class DecInstruction implements IInstruction {
  public mnemonic = "DEC";
  public minOperands = 1;
  public maxOperands = 1;

  public execute(ctx: ExecutionContext): void {
    const [dest] = ctx.operands;
    if (!dest) throw new Error("DEC requires 1 operand: DEC dest");

    const is16Bit = resolveIs16Bit(ctx.cpu, dest);
    const v = OperandEvaluator.getValue(ctx.cpu, dest, is16Bit);
    const { result } = ctx.cpu.flags.computeSub(v, 1, 0, is16Bit);
    // CF returned by computeSub is intentionally ignored
    OperandEvaluator.setValue(ctx.cpu, dest, result, is16Bit);
  }
}

// ─── NEG ─────────────────────────────────────────────────────────────────────

export class NegInstruction implements IInstruction {
  public mnemonic = "NEG";
  public minOperands = 1;
  public maxOperands = 1;

  public execute(ctx: ExecutionContext): void {
    const [dest] = ctx.operands;
    if (!dest) throw new Error("NEG requires 1 operand: NEG dest");

    const is16Bit = resolveIs16Bit(ctx.cpu, dest);
    const v = OperandEvaluator.getValue(ctx.cpu, dest, is16Bit);
    const { result, cf } = ctx.cpu.flags.computeSub(0, v, 0, is16Bit);

    OperandEvaluator.setValue(ctx.cpu, dest, result, is16Bit);
    // CF = 0 only when operand was 0
    ctx.cpu.flags.CF = cf;
  }
}

// ─── MUL / IMUL ──────────────────────────────────────────────────────────────

export class MulInstruction implements IInstruction {
  public mnemonic = "MUL";
  public minOperands = 1;
  public maxOperands = 1;

  public execute(ctx: ExecutionContext): void {
    const [src] = ctx.operands;
    if (!src) throw new Error("MUL requires 1 operand: MUL src");

    const s = src.trim().toUpperCase();
    if (ctx.cpu.registers.is8Bit(s)) {
      // AX = AL * src8
      const product = ctx.cpu.registers.al * ctx.cpu.registers.getByName(s);
      ctx.cpu.registers.ax = product & 0xffff;
      // CF=OF=1 if upper half of result is non-zero
      const overflow = (product & 0xff00) !== 0;
      ctx.cpu.flags.CF = overflow;
      ctx.cpu.flags.OF = overflow;
    } else {
      // DX:AX = AX * src16
      const srcVal =
        ctx.cpu.registers.is16Bit(s) && !s.startsWith("[")
          ? ctx.cpu.registers.getByName(s)
          : OperandEvaluator.getValue(ctx.cpu, src, true);
      const product = ctx.cpu.registers.ax * srcVal;
      ctx.cpu.registers.ax = product & 0xffff;
      ctx.cpu.registers.dx = (product >>> 16) & 0xffff;
      const overflow = product > 0xffff;
      ctx.cpu.flags.CF = overflow;
      ctx.cpu.flags.OF = overflow;
    }
    // ZF/SF/PF/AF are undefined for MUL — left unchanged
  }
}

export class ImulInstruction implements IInstruction {
  public mnemonic = "IMUL";
  public minOperands = 1;
  public maxOperands = 1;

  public execute(ctx: ExecutionContext): void {
    const [src] = ctx.operands;
    if (!src) throw new Error("IMUL requires 1 operand: IMUL src");

    const s = src.trim().toUpperCase();
    if (ctx.cpu.registers.is8Bit(s)) {
      // AX = signed(AL) * signed(src8)
      const product =
        toSigned(ctx.cpu.registers.al, false) *
        toSigned(ctx.cpu.registers.getByName(s), false);
      ctx.cpu.registers.ax = product & 0xffff;
      // CF=OF=0 if result fits in a sign-extended byte
      const fits = product >= -128 && product <= 127;
      ctx.cpu.flags.CF = !fits;
      ctx.cpu.flags.OF = !fits;
    } else {
      // DX:AX = signed(AX) * signed(src16)
      const srcVal =
        ctx.cpu.registers.is16Bit(s) && !s.startsWith("[")
          ? ctx.cpu.registers.getByName(s)
          : OperandEvaluator.getValue(ctx.cpu, src, true);
      const product =
        toSigned(ctx.cpu.registers.ax, true) * toSigned(srcVal, true);
      ctx.cpu.registers.ax = product & 0xffff;
      ctx.cpu.registers.dx = Math.floor(product / 0x10000) & 0xffff;
      // CF=OF=0 if result fits in a sign-extended word
      const fits = product >= -32768 && product <= 32767;
      ctx.cpu.flags.CF = !fits;
      ctx.cpu.flags.OF = !fits;
    }
    // ZF/SF/PF/AF are undefined for IMUL — left unchanged
  }
}

// ─── DIV / IDIV ──────────────────────────────────────────────────────────────

export class DivInstruction implements IInstruction {
  public mnemonic = "DIV";
  public minOperands = 1;
  public maxOperands = 1;

  public execute(ctx: ExecutionContext): void {
    const [src] = ctx.operands;
    if (!src) throw new Error("DIV requires 1 operand: DIV src");

    const s = src.trim().toUpperCase();
    if (ctx.cpu.registers.is8Bit(s)) {
      const divisor = ctx.cpu.registers.getByName(s);
      if (divisor === 0) throw new Error("Division by zero");
      const dividend = ctx.cpu.registers.ax;
      const quotient = Math.floor(dividend / divisor);
      const remainder = dividend % divisor;
      if (quotient > 0xff)
        throw new Error("Divide overflow (quotient does not fit in AL)");
      ctx.cpu.registers.al = quotient;
      ctx.cpu.registers.ah = remainder;
    } else {
      const divisor = OperandEvaluator.getValue(ctx.cpu, src, true);
      if (divisor === 0) throw new Error("Division by zero");
      const dividend =
        ((ctx.cpu.registers.dx << 16) | ctx.cpu.registers.ax) >>> 0;
      const quotient = Math.floor(dividend / divisor);
      const remainder = dividend % divisor;
      if (quotient > 0xffff)
        throw new Error("Divide overflow (quotient does not fit in AX)");
      ctx.cpu.registers.ax = quotient;
      ctx.cpu.registers.dx = remainder;
    }
    // All flags undefined for DIV — left unchanged
  }
}

export class IdivInstruction implements IInstruction {
  public mnemonic = "IDIV";
  public minOperands = 1;
  public maxOperands = 1;

  public execute(ctx: ExecutionContext): void {
    const [src] = ctx.operands;
    if (!src) throw new Error("IDIV requires 1 operand: IDIV src");

    const s = src.trim().toUpperCase();
    if (ctx.cpu.registers.is8Bit(s)) {
      const divisor = toSigned(ctx.cpu.registers.getByName(s), false);
      if (divisor === 0) throw new Error("Division by zero");
      const dividend = toSigned(ctx.cpu.registers.ax, true);
      let quotient = Math.trunc(dividend / divisor);
      const remainder = dividend % divisor;
      if (quotient < -128 || quotient > 127)
        throw new Error("Divide overflow (signed quotient does not fit in AL)");
      if (quotient < 0) quotient += 0x100; // store two's complement
      ctx.cpu.registers.al = quotient;
      ctx.cpu.registers.ah = remainder & 0xff;
    } else {
      const divisor = toSigned(
        OperandEvaluator.getValue(ctx.cpu, src, true),
        true,
      );
      if (divisor === 0) throw new Error("Division by zero");
      const dividend = toSigned(
        ((ctx.cpu.registers.dx << 16) | ctx.cpu.registers.ax) >>> 0,
        true,
      );
      let quotient = Math.trunc(dividend / divisor);
      const remainder = dividend % divisor;
      if (quotient < -32768 || quotient > 32767)
        throw new Error("Divide overflow (signed quotient does not fit in AX)");
      if (quotient < 0) quotient += 0x10000;
      ctx.cpu.registers.ax = quotient;
      ctx.cpu.registers.dx = remainder & 0xffff;
    }
    // All flags undefined for IDIV — left unchanged
  }
}
