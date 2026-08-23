import type { ExecutionContext, IInstruction } from "../Instruction";

// ─── Helpers ─────────────────────────────────────────────────────────────────

/** SI-side address (DS:SI by default) */
function siAddress(cpu: ExecutionContext["cpu"]): number {
  return (cpu.registers.ds << 4) + cpu.registers.si;
}

/** DI-side address (ES:DI — string ops always use ES for the DI side) */
function diAddress(cpu: ExecutionContext["cpu"]): number {
  return (cpu.registers.es << 4) + cpu.registers.di;
}

/** Advance SI/DI by ±size depending on the Direction Flag */
function advance(cpu: ExecutionContext["cpu"], size: number): void {
  const delta = cpu.flags.DF ? -size : size;
  cpu.registers.si = (cpu.registers.si + delta) & 0xffff;
  cpu.registers.di = (cpu.registers.di + delta) & 0xffff;
}

/** Advance only SI (LODS) */
function advanceSi(cpu: ExecutionContext["cpu"], size: number): void {
  const delta = cpu.flags.DF ? -size : size;
  cpu.registers.si = (cpu.registers.si + delta) & 0xffff;
}

/** Advance only DI (STOS/SCAS) */
function advanceDi(cpu: ExecutionContext["cpu"], size: number): void {
  const delta = cpu.flags.DF ? -size : size;
  cpu.registers.di = (cpu.registers.di + delta) & 0xffff;
}

// ─── MOVS ────────────────────────────────────────────────────────────────────

abstract class MovsInstruction implements IInstruction {
  public abstract mnemonic: string;
  public minOperands = 0;
  public maxOperands = 0;
  protected abstract size: number;

  public execute(ctx: ExecutionContext): void {
    const cpu = ctx.cpu;
    if (this.size === 1) {
      cpu.memory.write8(diAddress(cpu), cpu.memory.read8(siAddress(cpu)));
    } else {
      cpu.memory.write16(diAddress(cpu), cpu.memory.read16(siAddress(cpu)));
    }
    advance(cpu, this.size);
  }
}

export class MovsbInstruction extends MovsInstruction {
  public mnemonic = "MOVSB";
  protected size = 1;
}

export class MovswInstruction extends MovsInstruction {
  public mnemonic = "MOVSW";
  protected size = 2;
}

// ─── LODS ────────────────────────────────────────────────────────────────────

abstract class LodsInstruction implements IInstruction {
  public abstract mnemonic: string;
  public minOperands = 0;
  public maxOperands = 0;
  protected abstract size: number;

  public execute(ctx: ExecutionContext): void {
    const cpu = ctx.cpu;
    if (this.size === 1) {
      cpu.registers.al = cpu.memory.read8(siAddress(cpu));
    } else {
      cpu.registers.ax = cpu.memory.read16(siAddress(cpu));
    }
    advanceSi(cpu, this.size);
  }
}

export class LodsbInstruction extends LodsInstruction {
  public mnemonic = "LODSB";
  protected size = 1;
}

export class LodswInstruction extends LodsInstruction {
  public mnemonic = "LODSW";
  protected size = 2;
}

// ─── STOS ────────────────────────────────────────────────────────────────────

abstract class StosInstruction implements IInstruction {
  public abstract mnemonic: string;
  public minOperands = 0;
  public maxOperands = 0;
  protected abstract size: number;

  public execute(ctx: ExecutionContext): void {
    const cpu = ctx.cpu;
    if (this.size === 1) {
      cpu.memory.write8(diAddress(cpu), cpu.registers.al);
    } else {
      cpu.memory.write16(diAddress(cpu), cpu.registers.ax);
    }
    advanceDi(cpu, this.size);
  }
}

export class StosbInstruction extends StosInstruction {
  public mnemonic = "STOSB";
  protected size = 1;
}

export class StoswInstruction extends StosInstruction {
  public mnemonic = "STOSW";
  protected size = 2;
}

// ─── SCAS (compare AL/AX with ES:[DI]) ───────────────────────────────────────

abstract class ScasInstruction implements IInstruction {
  public abstract mnemonic: string;
  public minOperands = 0;
  public maxOperands = 0;
  protected abstract size: number;

  public execute(ctx: ExecutionContext): void {
    const cpu = ctx.cpu;
    const acc = this.size === 1 ? cpu.registers.al : cpu.registers.ax;
    const mem =
      this.size === 1
        ? cpu.memory.read8(diAddress(cpu))
        : cpu.memory.read16(diAddress(cpu));
    // Flags like SUB acc - mem; result discarded
    const { cf } = cpu.flags.computeSub(acc, mem, 0, this.size === 2);
    cpu.flags.CF = cf;
    advanceDi(cpu, this.size);
  }
}

export class ScasbInstruction extends ScasInstruction {
  public mnemonic = "SCASB";
  protected size = 1;
}

export class ScaswInstruction extends ScasInstruction {
  public mnemonic = "SCASW";
  protected size = 2;
}

// ─── CMPS (compare DS:[SI] with ES:[DI]) ─────────────────────────────────────

abstract class CmpsInstruction implements IInstruction {
  public abstract mnemonic: string;
  public minOperands = 0;
  public maxOperands = 0;
  protected abstract size: number;

  public execute(ctx: ExecutionContext): void {
    const cpu = ctx.cpu;
    const src =
      this.size === 1
        ? cpu.memory.read8(siAddress(cpu))
        : cpu.memory.read16(siAddress(cpu));
    const dst =
      this.size === 1
        ? cpu.memory.read8(diAddress(cpu))
        : cpu.memory.read16(diAddress(cpu));
    // Flags like SUB dst - src; result discarded
    const { cf } = cpu.flags.computeSub(dst, src, 0, this.size === 2);
    cpu.flags.CF = cf;
    advance(cpu, this.size);
  }
}

export class CmpsbInstruction extends CmpsInstruction {
  public mnemonic = "CMPSB";
  protected size = 1;
}

export class CmpswInstruction extends CmpsInstruction {
  public mnemonic = "CMPSW";
  protected size = 2;
}
