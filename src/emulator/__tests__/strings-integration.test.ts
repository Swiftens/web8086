import { describe, it, expect } from "vitest";
import { makeCPU, runProgram } from "./helpers";

// ─── String operations ───────────────────────────────────────────────────────

describe("MOVSB / MOVSW with REP", () => {
  it("copies a byte block", () => {
    const cpu = makeCPU();
    runProgram(
      cpu,
      `ORG 100h
    MOV AX, CS
    MOV DS, AX
    MOV ES, AX
    LEA SI, src
    LEA DI, dst
    MOV CX, 5
    CLD
    REP MOVSB
    HLT
src DB 'Hello'
dst DB 5 DUP(?)`,
    );
    const dstAddr =
      (cpu.registers.ds << 4) + (cpu.getDataLabelOffset("DST") ?? 0);
    expect(cpu.memory.read8(dstAddr)).toBe(0x48); // 'H'
    expect(cpu.memory.read8(dstAddr + 1)).toBe(0x65); // 'e'
    expect(cpu.memory.read8(dstAddr + 4)).toBe(0x6f); // 'o'
    expect(cpu.registers.cx).toBe(0);
  });

  it("copies words backward when DF is set", () => {
    const cpu = makeCPU();
    runProgram(
      cpu,
      `ORG 100h
    MOV AX, CS
    MOV DS, AX
    MOV ES, AX
    LEA SI, src + 2
    LEA DI, dst + 2
    MOV CX, 2
    STD
    REP MOVSW
    HLT
src DW 1111h, 2222h
dst DW ?, ?`,
    );
    const dstOff = cpu.getDataLabelOffset("DST") ?? 0;
    expect(cpu.memory.read16((cpu.registers.ds << 4) + dstOff)).toBe(0x1111);
    expect(cpu.memory.read16((cpu.registers.ds << 4) + dstOff + 2)).toBe(
      0x2222,
    );
  });
});

describe("STOSB / LODSB", () => {
  it("fills memory with AL via REP STOSB", () => {
    const cpu = makeCPU();
    runProgram(
      cpu,
      `ORG 100h
    MOV AX, CS
    MOV DS, AX
    MOV ES, AX
    LEA DI, buf
    MOV CX, 4
    MOV AL, 'X'
    CLD
    REP STOSB
    HLT
buf DB 4 DUP(?)`,
    );
    const off = cpu.getDataLabelOffset("BUF") ?? 0;
    for (let i = 0; i < 4; i++) {
      expect(cpu.memory.read8((cpu.registers.ds << 4) + off + i)).toBe(0x58);
    }
  });

  it("loads bytes from memory into AL", () => {
    const cpu = makeCPU();
    runProgram(
      cpu,
      `ORG 100h
    MOV AX, CS
    MOV DS, AX
    LEA SI, data
    LODSB
    LODSB
    HLT
data DB 11, 22, 33`,
    );
    expect(cpu.registers.al).toBe(22); // second load overwrites first
    expect(cpu.registers.si).toBe((cpu.getDataLabelOffset("DATA") ?? 0) + 2);
  });
});

describe("CMPSB with REPE", () => {
  it("stops at the first mismatch and reports remaining count", () => {
    const cpu = makeCPU();
    runProgram(
      cpu,
      `ORG 100h
    MOV AX, CS
    MOV DS, AX
    MOV ES, AX
    LEA SI, s1
    LEA DI, s2
    MOV CX, 4
    CLD
    REPE CMPSB
    HLT
s1 DB 'ABCD'
s2 DB 'ABXD'`,
    );
    // Mismatch on 3rd char: CX went 4 -> 3 -> 2 -> 1 (stopped after 3rd)
    expect(cpu.registers.cx).toBe(1);
    expect(cpu.flags.ZF).toBe(false);
  });

  it("consumes the full count on equal strings", () => {
    const cpu = makeCPU();
    runProgram(
      cpu,
      `ORG 100h
    MOV AX, CS
    MOV DS, AX
    MOV ES, AX
    LEA SI, a1
    LEA DI, a2
    MOV CX, 3
    CLD
    REPE CMPSB
    HLT
a1 DB 'XYZ'
a2 DB 'XYZ'`,
    );
    expect(cpu.registers.cx).toBe(0);
    expect(cpu.flags.ZF).toBe(true);
  });
});

describe("SCASB with REPNE", () => {
  it("searches for a character", () => {
    const cpu = makeCPU();
    runProgram(
      cpu,
      `ORG 100h
    MOV AX, CS
    MOV DS, AX
    MOV ES, AX
    LEA DI, str
    MOV CX, 5
    MOV AL, 'X'
    CLD
    REPNE SCASB
    HLT
str DB 'ABXDE'`,
    );
    // Found at 3rd char: CX 5->4->3->2, DI points past 'X'
    expect(cpu.registers.cx).toBe(2);
    expect(cpu.flags.ZF).toBe(true);
    const strOff = cpu.getDataLabelOffset("STR") ?? 0;
    expect(cpu.registers.di).toBe(strOff + 3);
  });
});

// ─── Integration: complete programs ──────────────────────────────────────────

describe("Integration programs", () => {
  it("prints a string character by character (LODSB + LOOP + INT 21h)", () => {
    const cpu = makeCPU();
    runProgram(
      cpu,
      `ORG 100h
    MOV AX, CS
    MOV DS, AX
    LEA SI, MSG
    MOV CX, 5
    CLD
COPY:
    LODSB
    MOV DL, AL
    MOV AH, 02h
    INT 21h
    LOOP COPY
    HLT
MSG DB 'Hello$'`,
    );
    expect(cpu.screen.getText()).toContain("Hello");
    expect(cpu.status).toBe("halted");
  });

  it("computes a sum with a conditional loop", () => {
    const cpu = makeCPU();
    runProgram(
      cpu,
      `ORG 100h
    MOV CX, 10
    XOR AX, AX
    MOV BX, 1
SUM:
    ADD AX, BX
    INC BX
    CMP BX, CX
    JBE SUM
    HLT`,
    );
    // Sum of 1..10 = 55
    expect(cpu.registers.ax).toBe(55);
  });

  it("reverses a string using the stack", () => {
    const cpu = makeCPU();
    runProgram(
      cpu,
      `ORG 100h
    MOV AX, CS
    MOV DS, AX
    LEA SI, TEXT
    MOV CX, 4
    CLD
PUSHLOOP:
    LODSB
    PUSH AX
    LOOP PUSHLOOP
    MOV CX, 4
    LEA DI, REV
POPLOOP:
    POP AX
    STOSB
    LOOP POPLOOP
    HLT
TEXT DB 'ABCD'
REV  DB 4 DUP(?)`,
    );
    const revOff = cpu.getDataLabelOffset("REV") ?? 0;
    const base = cpu.registers.ds << 4;
    expect(cpu.memory.read8(base + revOff)).toBe(0x44); // 'D'
    expect(cpu.memory.read8(base + revOff + 3)).toBe(0x41); // 'A'
  });

  it("swaps register halves with shifts and rotates", () => {
    const cpu = makeCPU();
    runProgram(
      cpu,
      `MOV AX, 1234h
MOV CL, 8
ROL AX, CL
HLT`,
    );
    expect(cpu.registers.ax).toBe(0x3412);
  });

  it("uses ADC/SBB for 32-bit arithmetic", () => {
    const cpu = makeCPU();
    runProgram(
      cpu,
      `; 0x0001FFFF + 0x00020001 = 0x00040000
    MOV AX, 0FFFFh
    MOV DX, 1
    ADD AX, 1
    ADC DX, 2
    HLT`,
    );
    expect(cpu.registers.ax).toBe(0);
    expect(cpu.registers.dx).toBe(4);
  });
});
