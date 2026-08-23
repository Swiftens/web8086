import type { ExecutionContext, IInstruction } from "../Instruction";
import { Flags } from "../Flags";

// ─── AAA — ASCII Adjust after Addition ───────────────────────────────────────

export class AaaInstruction implements IInstruction {
  public mnemonic = "AAA";
  public minOperands = 0;
  public maxOperands = 0;

  public execute(ctx: ExecutionContext): void {
    // if (AL low nibble > 9) or AF = 1: AL += 6, AH += 1, AF = CF = 1
    // else AF = CF = 0; in both cases clear the high nibble of AL
    if ((ctx.cpu.registers.al & 0x0f) > 9 || ctx.cpu.flags.AF) {
      ctx.cpu.registers.ax += 0x106;
      ctx.cpu.flags.AF = true;
      ctx.cpu.flags.CF = true;
    } else {
      ctx.cpu.flags.AF = false;
      ctx.cpu.flags.CF = false;
    }
    ctx.cpu.registers.al &= 0x0f;
  }
}

// ─── AAS — ASCII Adjust after Subtraction ────────────────────────────────────

export class AasInstruction implements IInstruction {
  public mnemonic = "AAS";
  public minOperands = 0;
  public maxOperands = 0;

  public execute(ctx: ExecutionContext): void {
    if ((ctx.cpu.registers.al & 0x0f) > 9 || ctx.cpu.flags.AF) {
      ctx.cpu.registers.ax -= 6;
      ctx.cpu.registers.ah -= 1;
      ctx.cpu.flags.AF = true;
      ctx.cpu.flags.CF = true;
    } else {
      ctx.cpu.flags.AF = false;
      ctx.cpu.flags.CF = false;
    }
    ctx.cpu.registers.al &= 0x0f;
  }
}

// ─── AAD — ASCII Adjust before Division ──────────────────────────────────────

export class AadInstruction implements IInstruction {
  public mnemonic = "AAD";
  public minOperands = 0;
  public maxOperands = 0;

  public execute(ctx: ExecutionContext): void {
    // AL = AH*10 + AL; AH = 0; ZF/SF/PF from AL
    const al = (ctx.cpu.registers.ah * 10 + ctx.cpu.registers.al) & 0xff;
    ctx.cpu.registers.al = al;
    ctx.cpu.registers.ah = 0;
    ctx.cpu.flags.ZF = al === 0;
    ctx.cpu.flags.SF = (al & 0x80) !== 0;
    ctx.cpu.flags.PF = Flags.calculateParity(al);
  }
}

// ─── AAM — ASCII Adjust after Multiplication ─────────────────────────────────

export class AamInstruction implements IInstruction {
  public mnemonic = "AAM";
  public minOperands = 0;
  public maxOperands = 0;

  public execute(ctx: ExecutionContext): void {
    // AH = AL / 10; AL = AL % 10; ZF/SF/PF from AL
    const al = ctx.cpu.registers.al;
    ctx.cpu.registers.ah = Math.floor(al / 10);
    ctx.cpu.registers.al = al % 10;
    ctx.cpu.flags.ZF = ctx.cpu.registers.al === 0;
    ctx.cpu.flags.SF = (ctx.cpu.registers.al & 0x80) !== 0;
    ctx.cpu.flags.PF = Flags.calculateParity(ctx.cpu.registers.al);
  }
}

// ─── DAA — Decimal Adjust after Addition ─────────────────────────────────────

export class DaaInstruction implements IInstruction {
  public mnemonic = "DAA";
  public minOperands = 0;
  public maxOperands = 0;

  public execute(ctx: ExecutionContext): void {
    const oldAl = ctx.cpu.registers.al;
    const oldCf = ctx.cpu.flags.CF;

    if ((oldAl & 0x0f) > 9 || ctx.cpu.flags.AF) {
      ctx.cpu.registers.al += 6;
      ctx.cpu.flags.AF = true;
    } else {
      ctx.cpu.flags.AF = false;
    }

    if (oldAl > 0x99 || oldCf) {
      ctx.cpu.registers.al += 0x60;
      ctx.cpu.flags.CF = true;
    } else {
      ctx.cpu.flags.CF = false;
    }

    ctx.cpu.registers.al &= 0xff;
    // ZF/SF/PF from result; OF undefined (left unchanged)
    const al = ctx.cpu.registers.al;
    ctx.cpu.flags.ZF = al === 0;
    ctx.cpu.flags.SF = (al & 0x80) !== 0;
    ctx.cpu.flags.PF = Flags.calculateParity(al);
  }
}

// ─── DAS — Decimal Adjust after Subtraction ──────────────────────────────────

export class DasInstruction implements IInstruction {
  public mnemonic = "DAS";
  public minOperands = 0;
  public maxOperands = 0;

  public execute(ctx: ExecutionContext): void {
    const oldAl = ctx.cpu.registers.al;
    const oldCf = ctx.cpu.flags.CF;

    if ((oldAl & 0x0f) > 9 || ctx.cpu.flags.AF) {
      ctx.cpu.registers.al -= 6;
      ctx.cpu.flags.AF = true;
    } else {
      ctx.cpu.flags.AF = false;
    }

    if (oldAl > 0x99 || oldCf) {
      ctx.cpu.registers.al -= 0x60;
      ctx.cpu.flags.CF = true;
    } else {
      ctx.cpu.flags.CF = false;
    }

    ctx.cpu.registers.al &= 0xff;
    const al = ctx.cpu.registers.al;
    ctx.cpu.flags.ZF = al === 0;
    ctx.cpu.flags.SF = (al & 0x80) !== 0;
    ctx.cpu.flags.PF = Flags.calculateParity(al);
  }
}
