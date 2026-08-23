import type { ExecutionContext, IInstruction } from "../Instruction";
import { push16, pop16, readWordOperand, writeWordOperand } from "./shared";

// ─── PUSH ────────────────────────────────────────────────────────────────────

export class PushInstruction implements IInstruction {
  public mnemonic = "PUSH";
  public minOperands = 1;
  public maxOperands = 1;

  public execute(ctx: ExecutionContext): void {
    const [src] = ctx.operands;
    if (!src) throw new Error("PUSH requires 1 operand: PUSH src16");
    push16(ctx.cpu, readWordOperand(ctx.cpu, src));
  }
}

// ─── POP ─────────────────────────────────────────────────────────────────────

export class PopInstruction implements IInstruction {
  public mnemonic = "POP";
  public minOperands = 1;
  public maxOperands = 1;

  public execute(ctx: ExecutionContext): void {
    const [dest] = ctx.operands;
    if (!dest) throw new Error("POP requires 1 operand: POP dest16");

    const d = dest.trim().toUpperCase();
    if (d === "CS") throw new Error("POP cannot target CS");

    const value = pop16(ctx.cpu);
    writeWordOperand(ctx.cpu, dest, value);
  }
}

// ─── PUSHA / POPA (80186-style, listed by the reference) ─────────────────────

export class PushaInstruction implements IInstruction {
  public mnemonic = "PUSHA";
  public minOperands = 0;
  public maxOperands = 0;

  public execute(ctx: ExecutionContext): void {
    const sp = ctx.cpu.registers.sp;
    // Order: AX, CX, DX, BX, original SP, BP, SI, DI
    push16(ctx.cpu, ctx.cpu.registers.ax);
    push16(ctx.cpu, ctx.cpu.registers.cx);
    push16(ctx.cpu, ctx.cpu.registers.dx);
    push16(ctx.cpu, ctx.cpu.registers.bx);
    push16(ctx.cpu, sp);
    push16(ctx.cpu, ctx.cpu.registers.bp);
    push16(ctx.cpu, ctx.cpu.registers.si);
    push16(ctx.cpu, ctx.cpu.registers.di);
  }
}

export class PopaInstruction implements IInstruction {
  public mnemonic = "POPA";
  public minOperands = 0;
  public maxOperands = 0;

  public execute(ctx: ExecutionContext): void {
    // Reverse order: DI, SI, BP, (discard SP), BX, DX, CX, AX
    ctx.cpu.registers.di = pop16(ctx.cpu);
    ctx.cpu.registers.si = pop16(ctx.cpu);
    ctx.cpu.registers.bp = pop16(ctx.cpu);
    pop16(ctx.cpu); // original SP value is discarded
    ctx.cpu.registers.bx = pop16(ctx.cpu);
    ctx.cpu.registers.dx = pop16(ctx.cpu);
    ctx.cpu.registers.cx = pop16(ctx.cpu);
    ctx.cpu.registers.ax = pop16(ctx.cpu);
  }
}

// ─── PUSHF / POPF ────────────────────────────────────────────────────────────

export class PushfInstruction implements IInstruction {
  public mnemonic = "PUSHF";
  public minOperands = 0;
  public maxOperands = 0;

  public execute(ctx: ExecutionContext): void {
    push16(ctx.cpu, ctx.cpu.flags.raw);
  }
}

export class PopfInstruction implements IInstruction {
  public mnemonic = "POPF";
  public minOperands = 0;
  public maxOperands = 0;

  public execute(ctx: ExecutionContext): void {
    ctx.cpu.flags.raw = pop16(ctx.cpu);
  }
}
