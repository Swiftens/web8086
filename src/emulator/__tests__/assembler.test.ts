import { describe, it, expect } from "vitest";
import { Assembler } from "../Assembler";
import { makeCPU, runProgram } from "./helpers";

describe("Assembler.parse", () => {
  it("maps labels to instruction indices", () => {
    const prog = Assembler.parse(`start:
NOP
loop1:
NOP
JMP loop1`);
    expect(prog.labels.get("START")).toBe(0);
    expect(prog.labels.get("LOOP1")).toBe(1);
    expect(prog.instructions).toHaveLength(3);
  });

  it("handles ORG directive", () => {
    const prog = Assembler.parse(`ORG 200h
NOP`);
    expect(prog.instructions[0]?.ip).toBe(0x200);
  });

  it("parses REP prefixes into the prefixed instruction", () => {
    const prog = Assembler.parse("REP MOVSB");
    expect(prog.instructions).toHaveLength(1);
    expect(prog.instructions[0]?.mnemonic).toBe("MOVSB");
    expect(prog.instructions[0]?.prefix).toBe("REP");
  });

  it("records an error for a bare prefix", () => {
    const prog = Assembler.parse("REP");
    expect(prog.errors.length).toBeGreaterThan(0);
  });

  it("allocates named DB/DW variables with initial bytes", () => {
    const prog = Assembler.parse(`NOP
myByte DB 42h
myWord DW 1234h
str DB 'AB'`);
    expect(prog.dataLabels.get("MYBYTE")).toBeDefined();
    expect(prog.dataLabels.get("MYWORD")).toBeDefined();
    expect(prog.dataLabels.get("STR")).toBeDefined();

    // Data region starts after code (IP advances +2 per instruction)
    expect(prog.dataLabels.get("MYBYTE")).toBe(0x0102);
    expect(prog.dataLabels.get("MYWORD")).toBe(0x0103);
    expect(prog.dataLabels.get("STR")).toBe(0x0105);

    const allBytes = prog.dataEntries.flatMap((e) => e.bytes);
    expect(allBytes[0]).toBe(0x42);
    expect(allBytes[1]).toBe(0x34); // little-endian word
    expect(allBytes[2]).toBe(0x12);
    expect(allBytes[3]).toBe(0x41); // 'A'
    expect(allBytes[4]).toBe(0x42); // 'B'
  });

  it("expands DUP repetitions and '?' placeholders", () => {
    const prog = Assembler.parse("buf DB 3 DUP(7), ?, 2 DUP(9)");
    const bytes = prog.dataEntries[0]?.bytes ?? [];
    expect(bytes).toEqual([7, 7, 7, 0, 9, 9]);
  });

  it("rebinds a standalone label to a following data directive", () => {
    const prog = Assembler.parse(`table:
DB 1, 2, 3`);
    expect(prog.labels.has("TABLE")).toBe(false);
    expect(prog.dataLabels.get("TABLE")).toBeDefined();
  });

  it("builds ipToIndex for return-address resolution", () => {
    const prog = Assembler.parse(
      "NOP\nNOP\nNOP".replace(/\n/g, String.fromCharCode(10)),
    );
    expect(prog.ipToIndex.get(0x0100)).toBe(0);
    expect(prog.ipToIndex.get(0x0102)).toBe(1);
    expect(prog.ipToIndex.get(0x0104)).toBe(2);
  });
});

describe("Compile-time validation (via CPU.compile)", () => {
  it("rejects unknown mnemonics with line numbers", () => {
    const cpu = makeCPU();
    const ok = cpu.compile("FROBNICATE AX");
    expect(ok).toBe(false);
    expect(cpu.messages.join(" ")).toMatch(/Line 1.*FROBNICATE/);
  });

  it("rejects wrong operand counts when metadata is declared", () => {
    const cpu = makeCPU();
    const ok = cpu.compile("INC AX, BX");
    expect(ok).toBe(false);
    expect(cpu.messages.join(" ")).toMatch(/at most 1 operand/);
  });

  it("accepts valid programs", () => {
    const cpu = makeCPU();
    expect(
      cpu.compile(`MOV AX, 5
HLT`),
    ).toBe(true);
  });
});

describe("Data variables at runtime", () => {
  it("reads and writes named DB/DW variables", () => {
    const cpu = makeCPU();
    runProgram(
      cpu,
      `MOV AL, myByte
MOV BL, AL
MOV myByte, 99
MOV CL, myByte
MOV AX, myWord
HLT
myByte DB 10
myWord DW 0BEEFh`,
    );
    expect(cpu.registers.bl).toBe(10);
    expect(cpu.registers.cl).toBe(99);
    expect(cpu.registers.ax).toBe(0xbeef);
  });

  it("uses LEA to load variable offsets", () => {
    const cpu = makeCPU();
    runProgram(
      cpu,
      `LEA BX, arr
MOV AL, [BX]
MOV AL, [BX+1]
HLT
arr DB 11, 22`,
    );
    // After both MOVs AL holds the second element
    expect(cpu.registers.al).toBe(22);
    expect(cpu.getDataLabelOffset("ARR")).toBeDefined();
  });
});
