import type { ExecutionContext, IInstruction } from "../Instruction";
import { OperandEvaluator } from "../Instruction";
import { Flags } from "../Flags";
import { push16, pop16 } from "./shared";

// ─── Conditional jump predicates ─────────────────────────────────────────────

type FlagPredicate = (f: Flags) => boolean;

const CONDITIONS: Record<string, FlagPredicate> = {
  // Unsigned comparisons
  JA: (f) => !f.CF && !f.ZF,
  JAE: (f) => !f.CF,
  JB: (f) => f.CF,
  JBE: (f) => f.CF || f.ZF,
  // Equality
  JE: (f) => f.ZF,
  JNE: (f) => !f.ZF,
  // Signed comparisons
  JG: (f) => !f.ZF && f.SF === f.OF,
  JGE: (f) => f.SF === f.OF,
  JL: (f) => f.SF !== f.OF,
  JLE: (f) => f.ZF || f.SF !== f.OF,
  // Individual flags
  JC: (f) => f.CF,
  JNC: (f) => !f.CF,
  JO: (f) => f.OF,
  JNO: (f) => !f.OF,
  JS: (f) => f.SF,
  JNS: (f) => !f.SF,
  JP: (f) => f.PF,
  JNP: (f) => !f.PF,
};

/** Aliases map to the canonical condition */
const ALIASES: Record<string, string> = {
  JNBE: "JA",
  JNAE: "JB",
  JNB: "JAE",
  JNC: "JAE",
  JNA: "JBE",
  JZ: "JE",
  JNZ: "JNE",
  JNLE: "JG",
  JNL: "JGE",
  JNGE: "JL",
  JNG: "JLE",
  JPO: "JNP",
  JPE: "JP",
};

/** Build a conditional jump instruction class for the given mnemonic */
function makeConditionalJump(mnemonic: string): IInstruction {
  const canonical = ALIASES[mnemonic] ?? mnemonic;
  const predicate = CONDITIONS[canonical];
  if (!predicate) throw new Error(`No condition defined for ${mnemonic}`);

  return {
    mnemonic,
    minOperands: 1,
    maxOperands: 1,
    execute(ctx: ExecutionContext): void {
      const [target] = ctx.operands;
      if (!target)
        throw new Error(`${mnemonic} requires a target label or address`);
      if (predicate(ctx.cpu.flags)) {
        ctx.cpu.jumpTo(target);
      }
    },
  };
}

// ─── JMP ─────────────────────────────────────────────────────────────────────

export class JmpInstruction implements IInstruction {
  public mnemonic = "JMP";
  public minOperands = 1;
  public maxOperands = 1;

  public execute(ctx: ExecutionContext): void {
    const [target] = ctx.operands;
    if (!target) throw new Error("JMP requires target label/address");
    ctx.cpu.jumpTo(target);
  }
}

// ─── JCXZ — jump if CX == 0 ──────────────────────────────────────────────────

export class JcxzInstruction implements IInstruction {
  public mnemonic = "JCXZ";
  public minOperands = 1;
  public maxOperands = 1;

  public execute(ctx: ExecutionContext): void {
    const [target] = ctx.operands;
    if (!target) throw new Error("JCXZ requires a target label or address");
    if (ctx.cpu.registers.cx === 0) {
      ctx.cpu.jumpTo(target);
    }
  }
}

// ─── LOOP family ─────────────────────────────────────────────────────────────

abstract class LoopInstruction implements IInstruction {
  public abstract mnemonic: string;
  public minOperands = 1;
  public maxOperands = 1;

  /** Extra condition beyond CX != 0 (null = none) */
  protected abstract extraCondition(f: Flags): boolean;

  public execute(ctx: ExecutionContext): void {
    const [target] = ctx.operands;
    if (!target)
      throw new Error(`${this.mnemonic} requires a target label or address`);

    ctx.cpu.registers.cx = (ctx.cpu.registers.cx - 1) & 0xffff;
    if (ctx.cpu.registers.cx !== 0 && this.extraCondition(ctx.cpu.flags)) {
      ctx.cpu.jumpTo(target);
    }
  }
}

export class LoopInstructionImpl extends LoopInstruction {
  public mnemonic = "LOOP";
  protected extraCondition(): boolean {
    return true;
  }
}

export class LoopeInstruction extends LoopInstruction {
  public mnemonic = "LOOPE";
  protected extraCondition(f: Flags): boolean {
    return f.ZF;
  }
}

export class LoopzInstruction extends LoopInstruction {
  public mnemonic = "LOOPZ";
  protected extraCondition(f: Flags): boolean {
    return f.ZF;
  }
}

export class LoopneInstruction extends LoopInstruction {
  public mnemonic = "LOOPNE";
  protected extraCondition(f: Flags): boolean {
    return !f.ZF;
  }
}

export class LoopnzInstruction extends LoopInstruction {
  public mnemonic = "LOOPNZ";
  protected extraCondition(f: Flags): boolean {
    return !f.ZF;
  }
}

// ─── CALL / RET / RETF ───────────────────────────────────────────────────────

export class CallInstruction implements IInstruction {
  public mnemonic = "CALL";
  public minOperands = 1;
  public maxOperands = 1;

  public execute(ctx: ExecutionContext): void {
    const [target] = ctx.operands;
    if (!target) throw new Error("CALL requires a target label or address");

    // Push the IP of the instruction following the CALL
    const program = ctx.cpu.program;
    const nextInstr = program?.instructions[ctx.cpu.currentInstructionIndex];
    const returnIp = nextInstr
      ? nextInstr.ip
      : ((ctx.cpu.currentInstruction?.ip ?? 0) + 2) & 0xffff;
    push16(ctx.cpu, returnIp);

    ctx.cpu.jumpTo(target);
  }
}

export class RetInstruction implements IInstruction {
  public mnemonic = "RET";
  public minOperands = 0;
  public maxOperands = 1;

  public execute(ctx: ExecutionContext): void {
    const [imm] = ctx.operands;
    const ip = pop16(ctx.cpu);
    if (imm) {
      // RET n releases n bytes of stack arguments
      ctx.cpu.registers.sp =
        (ctx.cpu.registers.sp + OperandEvaluator.parseImmediate(imm)) & 0xffff;
    }
    ctx.cpu.jumpToIp(ip);
  }
}

export class RetfInstruction implements IInstruction {
  public mnemonic = "RETF";
  public minOperands = 0;
  public maxOperands = 1;

  public execute(ctx: ExecutionContext): void {
    const [imm] = ctx.operands;
    const ip = pop16(ctx.cpu);
    const cs = pop16(ctx.cpu);
    if (imm) {
      ctx.cpu.registers.sp =
        (ctx.cpu.registers.sp + OperandEvaluator.parseImmediate(imm)) & 0xffff;
    }
    ctx.cpu.registers.cs = cs;
    ctx.cpu.jumpToIp(ip);
  }
}

// ─── INT / INTO / IRET ───────────────────────────────────────────────────────

export class IntInstruction implements IInstruction {
  public mnemonic = "INT";
  public minOperands = 1;
  public maxOperands = 1;

  public execute(ctx: ExecutionContext): void {
    const [intNumStr] = ctx.operands;
    const intNum = OperandEvaluator.parseImmediate(intNumStr ?? "0");
    ctx.cpu.handleInterrupt(intNum);
  }
}

export class IntoInstruction implements IInstruction {
  public mnemonic = "INTO";
  public minOperands = 0;
  public maxOperands = 0;

  public execute(ctx: ExecutionContext): void {
    if (ctx.cpu.flags.OF) {
      // Overflow occurred: behave like INT 4 (no handler loaded -> report + halt)
      ctx.cpu.handleInterrupt(4);
      ctx.cpu.halt();
    }
  }
}

export class IretInstruction implements IInstruction {
  public mnemonic = "IRET";
  public minOperands = 0;
  public maxOperands = 0;

  public execute(ctx: ExecutionContext): void {
    // Pop in reverse order of INT's pushes: IP, CS, FLAGS
    const ip = pop16(ctx.cpu);
    const cs = pop16(ctx.cpu);
    const fl = pop16(ctx.cpu);
    ctx.cpu.flags.raw = fl;
    ctx.cpu.registers.cs = cs;
    ctx.cpu.jumpToIp(ip);
  }
}

// ─── HLT / NOP ───────────────────────────────────────────────────────────────

export class HltInstruction implements IInstruction {
  public mnemonic = "HLT";
  public minOperands = 0;
  public maxOperands = 0;

  public execute(ctx: ExecutionContext): void {
    ctx.cpu.halt();
  }
}

export class NopInstruction implements IInstruction {
  public mnemonic = "NOP";
  public minOperands = 0;
  public maxOperands = 0;

  // NOP has no effect; the parameter is omitted since it is unused
  public execute(): void {}
}

// ─── Registry helper ─────────────────────────────────────────────────────────

/** All control-flow instructions including every conditional-jump alias */
export function createControlFlowInstructions(): IInstruction[] {
  const list: IInstruction[] = [
    new JmpInstruction(),
    new JcxzInstruction(),
    new LoopInstructionImpl(),
    new LoopeInstruction(),
    new LoopzInstruction(),
    new LoopneInstruction(),
    new LoopnzInstruction(),
    new CallInstruction(),
    new RetInstruction(),
    new RetfInstruction(),
    new IntInstruction(),
    new IntoInstruction(),
    new IretInstruction(),
    new HltInstruction(),
    new NopInstruction(),
  ];

  for (const mnemonic of Object.keys(CONDITIONS)) {
    list.push(makeConditionalJump(mnemonic));
  }
  for (const alias of Object.keys(ALIASES)) {
    list.push(makeConditionalJump(alias));
  }

  return list;
}
