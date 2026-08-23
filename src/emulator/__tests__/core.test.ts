import { describe, it, expect } from "vitest";
import { makeCPU, runProgram, stepN } from "./helpers";

// ─── Data transfer ───────────────────────────────────────────────────────────

describe("MOV", () => {
  it("moves immediates, registers, and memory", () => {
    const cpu = makeCPU();
    runProgram(
      cpu,
      `MOV AX, 1234h
MOV BX, AX
MOV [BX], AX
MOV CX, [BX]
MOV DL, 'Z'
HLT`,
    );
    expect(cpu.registers.ax).toBe(0x1234);
    expect(cpu.registers.bx).toBe(0x1234);
    expect(cpu.registers.cx).toBe(0x1234);
    expect(cpu.registers.dl).toBe(0x5a);
  });

  it("moves segment registers and rejects CS as destination", () => {
    const cpu = makeCPU();
    runProgram(cpu, "MOV AX, CS\nMOV DS, AX\nHLT");
    expect(cpu.registers.ds).toBe(cpu.registers.cs);

    const bad = makeCPU();
    bad.compile("MOV CS, AX");
    bad.step(); // rejected at execution time
    expect(bad.status).toBe("error");
  });
});

describe("XCHG", () => {
  it("swaps registers and memory", () => {
    const cpu = makeCPU();
    runProgram(
      cpu,
      `MOV AX, 1111h
MOV BX, 2222h
XCHG AX, BX
HLT`,
    );
    expect(cpu.registers.ax).toBe(0x2222);
    expect(cpu.registers.bx).toBe(0x1111);
  });

  it("swaps a register with memory", () => {
    const cpu = makeCPU();
    runProgram(
      cpu,
      `MOV AX, 0AAAAh
MOV BX, 100h
MOV [BX], 55h
XCHG AL, [BX]
HLT`,
    );
    expect(cpu.registers.al).toBe(0x55);
    expect(cpu.memory.read8((cpu.registers.ds << 4) + 0x100)).toBe(0xaa);
  });
});

describe("LEA / LDS / LES", () => {
  it("computes effective offsets", () => {
    const cpu = makeCPU();
    runProgram(
      cpu,
      `MOV BX, 100h
MOV SI, 20h
LEA AX, [BX+SI+4]
HLT`,
    );
    expect(cpu.registers.ax).toBe(0x124);
  });

  it("loads far pointers with LDS/LES", () => {
    const cpu = makeCPU();
    runProgram(
      cpu,
      `LDS SI, [farPtr]
HLT
farPtr DW 0BEEFh, 0ABCDh`,
    );
    expect(cpu.registers.si).toBe(0xbeef);
    expect(cpu.registers.ds).toBe(0xabcd);
  });
});

describe("XLATB", () => {
  it("translates AL through a lookup table", () => {
    const cpu = makeCPU();
    runProgram(
      cpu,
      `LEA BX, table
MOV AL, 2
XLATB
HLT
table DB 'ABCDE'`,
    );
    expect(cpu.registers.al).toBe(0x43); // 'C'
  });
});

describe("IN / OUT", () => {
  it("writes and reads back virtual ports", () => {
    const cpu = makeCPU();
    runProgram(
      cpu,
      `MOV AL, 5Ah
OUT 60h, AL
MOV BL, 0
IN AL, 60h
MOV BH, AL
MOV DX, 61h
MOV AX, 1234h
OUT DX, AX
IN AX, 61h
MOV CX, AX
HLT`,
    );
    expect(cpu.registers.bh).toBe(0x5a); // byte port round-trip
    expect(cpu.registers.cx).toBe(0x1234); // word port round-trip
  });
});

describe("CBW / CWD", () => {
  it("sign-extends AL into AX and AX into DX:AX", () => {
    const cpu = makeCPU();
    runProgram(
      cpu,
      `MOV AL, 80h
CBW
MOV BX, AX
MOV AX, 8000h
CWD
HLT`,
    );
    expect(cpu.registers.bx).toBe(0xff80);
    expect(cpu.registers.dx).toBe(0xffff);
  });
});

// ─── Stack ───────────────────────────────────────────────────────────────────

describe("PUSH / POP", () => {
  it("round-trips values through the stack", () => {
    const cpu = makeCPU();
    const spBefore = cpu.registers.sp;
    runProgram(
      cpu,
      `MOV AX, 1234h
PUSH AX
PUSH 0ABCDh
POP BX
POP CX
HLT`,
    );
    expect(cpu.registers.bx).toBe(0xabcd);
    expect(cpu.registers.cx).toBe(0x1234);
    expect(cpu.registers.sp).toBe(spBefore);
  });

  it("stores little-endian words at SS:SP", () => {
    const cpu = makeCPU();
    stepN(cpu, "PUSH 1234h", 1);
    const addr = (cpu.registers.ss << 4) + cpu.registers.sp;
    expect(cpu.memory.read16(addr)).toBe(0x1234);
    expect(cpu.memory.read8(addr)).toBe(0x34);
    expect(cpu.memory.read8(addr + 1)).toBe(0x12);
  });
});

describe("PUSHA / POPA", () => {
  it("restores all registers", () => {
    const cpu = makeCPU();
    runProgram(
      cpu,
      `MOV AX, 1
MOV CX, 2
MOV DX, 3
MOV BX, 4
MOV BP, 5
MOV SI, 6
MOV DI, 7
PUSHA
MOV AX, 0
MOV CX, 0
MOV DX, 0
MOV BX, 0
MOV BP, 0
MOV SI, 0
MOV DI, 0
POPA
HLT`,
    );
    expect(cpu.registers.ax).toBe(1);
    expect(cpu.registers.cx).toBe(2);
    expect(cpu.registers.dx).toBe(3);
    expect(cpu.registers.bx).toBe(4);
    expect(cpu.registers.bp).toBe(5);
    expect(cpu.registers.si).toBe(6);
    expect(cpu.registers.di).toBe(7);
  });
});

describe("PUSHF / POPF / LAHF / SAHF", () => {
  it("moves flags through the stack and AH", () => {
    const cpu = makeCPU();
    runProgram(
      cpu,
      `STC
PUSHF
CLC
POPF
LAHF
MOV BL, AH
MOV AH, 0FFh
SAHF
HLT`,
    );
    expect(cpu.flags.CF).toBe(true); // restored by POPF
    expect(cpu.registers.bl).toBe(0x03); // CF=1, bit1 always 1
    expect(cpu.flags.CF).toBe(true); // set by SAHF from AH
    expect(cpu.flags.ZF).toBe(true);
    expect(cpu.flags.SF).toBe(true);
  });
});

// ─── Arithmetic ──────────────────────────────────────────────────────────────

describe("ADD / ADC", () => {
  it("sets CF, ZF, AF, OF correctly", () => {
    const cpu = makeCPU();
    runProgram(cpu, "MOV AL, 0F0h\nADD AL, 10h\nHLT");
    expect(cpu.registers.al).toBe(0);
    expect(cpu.flags.CF).toBe(true);
    expect(cpu.flags.ZF).toBe(true);
    expect(cpu.flags.OF).toBe(false);
  });

  it("detects signed overflow", () => {
    const cpu = makeCPU();
    runProgram(cpu, "MOV AL, 7Fh\nADD AL, 1\nHLT");
    expect(cpu.registers.al).toBe(0x80);
    expect(cpu.flags.OF).toBe(true);
    expect(cpu.flags.SF).toBe(true);
    expect(cpu.flags.CF).toBe(false);
  });

  it("chains carries with ADC", () => {
    const cpu = makeCPU();
    runProgram(
      cpu,
      `MOV AL, 0FFh
ADD AL, 1
MOV BL, 0
ADC BL, 0
HLT`,
    );
    expect(cpu.registers.al).toBe(0);
    expect(cpu.registers.bl).toBe(1); // carry propagated
  });
});

describe("SUB / SBB / CMP", () => {
  it("sets borrow and flags", () => {
    const cpu = makeCPU();
    runProgram(cpu, "MOV AL, 5\nSUB AL, 6\nHLT");
    expect(cpu.registers.al).toBe(0xff);
    expect(cpu.flags.CF).toBe(true);
    expect(cpu.flags.SF).toBe(true);
    expect(cpu.flags.OF).toBe(false);
  });

  it("borrows with SBB", () => {
    const cpu = makeCPU();
    runProgram(
      cpu,
      `STC
MOV AL, 5
SBB AL, 2
HLT`,
    );
    expect(cpu.registers.al).toBe(2); // 5 - 2 - 1
  });

  it("CMP discards the result but sets flags", () => {
    const cpu = makeCPU();
    runProgram(cpu, "MOV AL, 42h\nCMP AL, 42h\nHLT");
    expect(cpu.registers.al).toBe(0x42);
    expect(cpu.flags.ZF).toBe(true);
    expect(cpu.flags.CF).toBe(false);
  });
});

describe("INC / DEC", () => {
  it("updates flags but preserves CF", () => {
    const cpu = makeCPU();
    runProgram(
      cpu,
      `STC
MOV AL, 0FFh
INC AL
DEC AL
HLT`,
    );
    expect(cpu.registers.al).toBe(0xff);
    expect(cpu.flags.CF).toBe(true); // preserved by both
    expect(cpu.flags.ZF).toBe(false);
  });
});

describe("NEG", () => {
  it("negates and sets CF=1 for non-zero", () => {
    const cpu = makeCPU();
    runProgram(cpu, "MOV AL, 5\nNEG AL\nHLT");
    expect(cpu.registers.al).toBe(0xfb);
    expect(cpu.flags.CF).toBe(true);

    const zero = makeCPU();
    runProgram(zero, "MOV AL, 0\nNEG AL\nHLT");
    expect(zero.flags.CF).toBe(false);
    expect(zero.flags.ZF).toBe(true);
  });
});

describe("MUL / IMUL", () => {
  it("multiplies bytes into AX", () => {
    const cpu = makeCPU();
    runProgram(
      cpu,
      `MOV AL, 12
MOV BL, 10
MUL BL
HLT`,
    );
    expect(cpu.registers.ax).toBe(120);
    expect(cpu.flags.CF).toBe(false);
    expect(cpu.flags.OF).toBe(false);
  });

  it("sets CF/OF when the high half is non-zero", () => {
    const cpu = makeCPU();
    runProgram(
      cpu,
      `MOV AL, 100
MOV BL, 100
MUL BL
HLT`,
    );
    expect(cpu.registers.ax).toBe(10000);
    expect(cpu.flags.CF).toBe(true);
    expect(cpu.flags.OF).toBe(true);
  });

  it("multiplies words into DX:AX", () => {
    const cpu = makeCPU();
    runProgram(
      cpu,
      `MOV AX, 1000h
MOV BX, 10h
MUL BX
HLT`,
    );
    // 0x1000 * 0x10 = 0x10000 -> AX=0000, DX=0001
    expect(cpu.registers.ax).toBe(0);
    expect(cpu.registers.dx).toBe(1);
  });

  it("handles signed multiplication", () => {
    const cpu = makeCPU();
    runProgram(
      cpu,
      `MOV AL, 0FFh
MOV BL, 5
IMUL BL
HLT`,
    );
    expect(cpu.registers.ax).toBe(0xfffb); // -5
    expect(cpu.flags.CF).toBe(false);
    expect(cpu.flags.OF).toBe(false);
  });
});

describe("DIV / IDIV", () => {
  it("divides AX by an 8-bit operand", () => {
    const cpu = makeCPU();
    runProgram(
      cpu,
      `MOV AX, 100
MOV BL, 7
DIV BL
HLT`,
    );
    expect(cpu.registers.al).toBe(14);
    expect(cpu.registers.ah).toBe(2);
  });

  it("errors on divide overflow", () => {
    const cpu = makeCPU();
    runProgram(
      cpu,
      `MOV AX, 1000
MOV BL, 1
DIV BL
HLT`,
    );
    expect(cpu.status).toBe("error");
    expect(cpu.messages.join(" ")).toMatch(/Divide overflow/);
  });

  it("errors on division by zero", () => {
    const cpu = makeCPU();
    runProgram(
      cpu,
      `MOV AX, 5
MOV BL, 0
DIV BL
HLT`,
    );
    expect(cpu.status).toBe("error");
    expect(cpu.messages.join(" ")).toMatch(/Division by zero/);
  });

  it("performs signed division with negative remainder", () => {
    const cpu = makeCPU();
    runProgram(
      cpu,
      `MOV AX, 0FFF9h
MOV BL, 2
IDIV BL
HLT`,
    );
    expect(cpu.registers.al).toBe(0xfd); // -3
    expect(cpu.registers.ah).toBe(0xff); // -1
  });
});

// ─── BCD / ASCII adjust ──────────────────────────────────────────────────────

describe("BCD adjust instructions", () => {
  it("AAA corrects BCD addition (reference example)", () => {
    const cpu = makeCPU();
    runProgram(cpu, "MOV AX, 15\nAAA\nHLT");
    expect(cpu.registers.ah).toBe(1);
    expect(cpu.registers.al).toBe(5);
  });

  it("AAD prepares BCD for division (reference example)", () => {
    const cpu = makeCPU();
    runProgram(cpu, "MOV AX, 0105h\nAAD\nHLT");
    expect(cpu.registers.ah).toBe(0);
    expect(cpu.registers.al).toBe(0x0f);
  });

  it("AAM corrects BCD multiplication (reference example)", () => {
    const cpu = makeCPU();
    runProgram(cpu, "MOV AL, 15\nAAM\nHLT");
    expect(cpu.registers.ah).toBe(1);
    expect(cpu.registers.al).toBe(5);
  });

  it("DAA adjusts packed BCD addition", () => {
    const cpu = makeCPU();
    runProgram(
      cpu,
      `MOV AL, 28h
ADD AL, 34h
DAA
HLT`,
    );
    expect(cpu.registers.al).toBe(0x62); // BCD 28 + 34 = 62
  });

  it("DAS adjusts packed BCD subtraction", () => {
    const cpu = makeCPU();
    runProgram(
      cpu,
      `MOV AL, 45h
SUB AL, 27h
DAS
HLT`,
    );
    expect(cpu.registers.al).toBe(0x18); // BCD 45 - 27 = 18
  });
});
