import { expect } from "vitest";
import { CPU } from "../CPU";

export function makeCPU(): CPU {
  return new CPU();
}

function failCompilation(cpu: CPU): never {
  throw new Error("Compilation failed: " + cpu.messages.join(" | "));
}

/**
 * Compile a source program and step until halted, errored, or maxSteps.
 * Throws with compiler messages if compilation fails.
 */
export function runProgram(cpu: CPU, source: string, maxSteps = 200000): void {
  if (!cpu.compile(source)) failCompilation(cpu);
  let steps = 0;
  while (
    cpu.status !== "halted" &&
    cpu.status !== "error" &&
    steps < maxSteps
  ) {
    if (!cpu.step()) break;
    steps++;
  }
}

/** Compile then execute exactly N steps */
export function stepN(cpu: CPU, source: string, n: number): void {
  if (!cpu.compile(source)) failCompilation(cpu);
  for (let i = 0; i < n; i++) {
    if (!cpu.step()) break;
  }
}

export { expect };
