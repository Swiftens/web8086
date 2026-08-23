import type { ExecutionContext, IInstruction } from "../Instruction";

// ─── LAHF / SAHF ─────────────────────────────────────────────────────────────

export class LahfInstruction implements IInstruction {
  public mnemonic = "LAHF";
  public minOperands = 0;
  public maxOperands = 0;

  public execute(ctx: ExecutionContext): void {
    // AH = low byte of FLAGS (SF ZF - AF - PF - CF)
    ctx.cpu.registers.ah = ctx.cpu.flags.raw & 0xff;
  }
}

export class SahfInstruction implements IInstruction {
  public mnemonic = "SAHF";
  public minOperands = 0;
  public maxOperands = 0;

  public execute(ctx: ExecutionContext): void {
    // Load SF, ZF, AF, PF, CF from AH; reserved bits preserved
    const oldLow = ctx.cpu.flags.raw & 0xff;
    const newLow = (ctx.cpu.registers.ah & 0xd5) | (oldLow & 0x02); // keep bit 1
    ctx.cpu.flags.raw = (ctx.cpu.flags.raw & 0xff00) | newLow;
  }
}

// ─── Direct flag set/clear instructions ──────────────────────────────────────

abstract class FlagOpInstruction implements IInstruction {
  public abstract mnemonic: string;
  public minOperands = 0;
  public maxOperands = 0;

  public execute(ctx: ExecutionContext): void {
    switch (this.mnemonic) {
      case "CLC":
        ctx.cpu.flags.CF = false;
        break;
      case "STC":
        ctx.cpu.flags.CF = true;
        break;
      case "CMC":
        ctx.cpu.flags.CF = !ctx.cpu.flags.CF;
        break;
      case "CLD":
        ctx.cpu.flags.DF = false;
        break;
      case "STD":
        ctx.cpu.flags.DF = true;
        break;
      case "CLI":
        ctx.cpu.flags.IF = false;
        break;
      case "STI":
        ctx.cpu.flags.IF = true;
        break;
      default:
        throw new Error(`Unknown flag operation: ${this.mnemonic}`);
    }
  }
}

export class ClcInstruction extends FlagOpInstruction {
  public mnemonic = "CLC";
}
export class StcInstruction extends FlagOpInstruction {
  public mnemonic = "STC";
}
export class CmcInstruction extends FlagOpInstruction {
  public mnemonic = "CMC";
}
export class CldInstruction extends FlagOpInstruction {
  public mnemonic = "CLD";
}
export class StdInstruction extends FlagOpInstruction {
  public mnemonic = "STD";
}
export class CliInstruction extends FlagOpInstruction {
  public mnemonic = "CLI";
}
export class StiInstruction extends FlagOpInstruction {
  public mnemonic = "STI";
}
