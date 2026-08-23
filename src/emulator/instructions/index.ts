import type { InstructionSet } from "../InstructionSet";
import type { IInstruction } from "../Instruction";

import {
  MovInstruction,
  XchgInstruction,
  LeaInstruction,
  LdsInstruction,
  LesInstruction,
  XlatbInstruction,
  InInstruction,
  OutInstruction,
  CbwInstruction,
  CwdInstruction,
} from "./dataTransfer";
import {
  PushInstruction,
  PopInstruction,
  PushaInstruction,
  PopaInstruction,
  PushfInstruction,
  PopfInstruction,
} from "./stack";
import {
  LahfInstruction,
  SahfInstruction,
  ClcInstruction,
  StcInstruction,
  CmcInstruction,
  CldInstruction,
  StdInstruction,
  CliInstruction,
  StiInstruction,
} from "./flagOps";
import {
  AddInstruction,
  AdcInstruction,
  SubInstruction,
  SbbInstruction,
  CmpInstruction,
  IncInstruction,
  DecInstruction,
  NegInstruction,
  MulInstruction,
  ImulInstruction,
  DivInstruction,
  IdivInstruction,
} from "./arithmetic";
import {
  AaaInstruction,
  AasInstruction,
  AadInstruction,
  AamInstruction,
  DaaInstruction,
  DasInstruction,
} from "./bcdAdjust";
import {
  AndInstruction,
  OrInstruction,
  XorInstruction,
  NotInstruction,
  TestInstruction,
  ShlInstruction,
  SalInstruction,
  ShrInstruction,
  SarInstruction,
  RolInstruction,
  RorInstruction,
  RclInstruction,
  RcrInstruction,
} from "./logic";
import {
  MovsbInstruction,
  MovswInstruction,
  CmpsbInstruction,
  CmpswInstruction,
  LodsbInstruction,
  LodswInstruction,
  ScasbInstruction,
  ScaswInstruction,
  StosbInstruction,
  StoswInstruction,
} from "./stringOps";
import { createControlFlowInstructions } from "./controlFlow";

/** Register every supported 8086 instruction into the set */
export function registerAll(instructionSet: InstructionSet): void {
  const all: IInstruction[] = [
    // Data transfer
    new MovInstruction(),
    new XchgInstruction(),
    new LeaInstruction(),
    new LdsInstruction(),
    new LesInstruction(),
    new XlatbInstruction(),
    new InInstruction(),
    new OutInstruction(),
    new CbwInstruction(),
    new CwdInstruction(),
    // Stack
    new PushInstruction(),
    new PopInstruction(),
    new PushaInstruction(),
    new PopaInstruction(),
    new PushfInstruction(),
    new PopfInstruction(),
    // Flag operations
    new LahfInstruction(),
    new SahfInstruction(),
    new ClcInstruction(),
    new StcInstruction(),
    new CmcInstruction(),
    new CldInstruction(),
    new StdInstruction(),
    new CliInstruction(),
    new StiInstruction(),
    // Arithmetic
    new AddInstruction(),
    new AdcInstruction(),
    new SubInstruction(),
    new SbbInstruction(),
    new CmpInstruction(),
    new IncInstruction(),
    new DecInstruction(),
    new NegInstruction(),
    new MulInstruction(),
    new ImulInstruction(),
    new DivInstruction(),
    new IdivInstruction(),
    // BCD / ASCII adjust
    new AaaInstruction(),
    new AasInstruction(),
    new AadInstruction(),
    new AamInstruction(),
    new DaaInstruction(),
    new DasInstruction(),
    // Logic
    new AndInstruction(),
    new OrInstruction(),
    new XorInstruction(),
    new NotInstruction(),
    new TestInstruction(),
    // Shifts & rotates
    new ShlInstruction(),
    new SalInstruction(),
    new ShrInstruction(),
    new SarInstruction(),
    new RolInstruction(),
    new RorInstruction(),
    new RclInstruction(),
    new RcrInstruction(),
    // String operations
    new MovsbInstruction(),
    new MovswInstruction(),
    new CmpsbInstruction(),
    new CmpswInstruction(),
    new LodsbInstruction(),
    new LodswInstruction(),
    new ScasbInstruction(),
    new ScaswInstruction(),
    new StosbInstruction(),
    new StoswInstruction(),
    // Control flow (incl. all conditional jumps and aliases)
    ...createControlFlowInstructions(),
  ];

  for (const instruction of all) {
    instructionSet.register(instruction);
  }
}
