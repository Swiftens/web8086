import type { IInstruction } from "./Instruction";
import { registerAll } from "./instructions";

// ─── Instruction Set Registry ────────────────────────────────────────────────

export class InstructionSet {
  private instructions: Map<string, IInstruction> = new Map();

  constructor() {
    registerAll(this);
  }

  public register(instruction: IInstruction): void {
    this.instructions.set(instruction.mnemonic.toUpperCase(), instruction);
  }

  public get(mnemonic: string): IInstruction | undefined {
    return this.instructions.get(mnemonic.toUpperCase());
  }

  public has(mnemonic: string): boolean {
    return this.instructions.has(mnemonic.toUpperCase());
  }

  public getAllMnemonics(): string[] {
    return Array.from(this.instructions.keys()).sort();
  }
}
