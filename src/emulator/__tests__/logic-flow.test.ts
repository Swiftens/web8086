import { describe, it, expect } from "vitest";
import { makeCPU, runProgram } from "./helpers";

// ─── Logic ───────────────────────────────────────────────────────────────────

describe("AND / OR / XOR / TEST", () => {
  it("clears CF and OF, sets ZF/SF/PF from result", () => {
    const cpu = makeCPU();
    runProgram(
      cpu,
      `STC
MOV AL, 0C3h
AND AL, 7Bh
HLT`,
    );
    expect(cpu.registers.al).toBe(0x43);
    expect(cpu.flags.CF).toBe(false);
    expect(cpu.flags.OF).toBe(false);
    expect(cpu.flags.ZF).toBe(false);

    const zero = makeCPU();
    runProgram(
      zero,
      `MOV AL, 0FFh
AND AL, 0
HLT`,
    );
    expect(zero.flags.ZF).toBe(true);
    expect(zero.flags.PF).toBe(true); // 8 ones = even parity
  });

  it("OR combines bits", () => {
    const cpu = makeCPU();
    runProgram(
      cpu,
      `MOV AL, 0F0h
OR AL, 0Fh
HLT`,
    );
    expect(cpu.registers.al).toBe(0xff);
  });

  it("XOR clears a register", () => {
    const cpu = makeCPU();
    runProgram(
      cpu,
      `MOV AX, 1234h
XOR AX, AX
HLT`,
    );
    expect(cpu.registers.ax).toBe(0);
    expect(cpu.flags.ZF).toBe(true);
  });

  it("TEST does not modify the destination", () => {
    const cpu = makeCPU();
    runProgram(
      cpu,
      `MOV AL, 80h
TEST AL, 80h
HLT`,
    );
    expect(cpu.registers.al).toBe(0x80);
    expect(cpu.flags.ZF).toBe(false);
    expect(cpu.flags.SF).toBe(true);
  });
});

describe("NOT", () => {
  it("complements without touching flags", () => {
    const cpu = makeCPU();
    runProgram(
      cpu,
      `MOV AL, 0Fh
NOT AL
HLT`,
    );
    expect(cpu.registers.al).toBe(0xf0);
  });
});

// ─── Shifts ──────────────────────────────────────────────────────────────────

describe("SHL / SAL", () => {
  it("shifts left with carry out", () => {
    const cpu = makeCPU();
    runProgram(
      cpu,
      `MOV AL, 0C0h
SHL AL, 1
HLT`,
    );
    expect(cpu.registers.al).toBe(0x80);
    expect(cpu.flags.CF).toBe(true);
    expect(cpu.flags.OF).toBe(false); // sign unchanged for this case
  });

  it("shifts by CL count", () => {
    const cpu = makeCPU();
    runProgram(
      cpu,
      `MOV AL, 1
MOV CL, 4
SHL AL, CL
HLT`,
    );
    expect(cpu.registers.al).toBe(0x10);
  });
});

describe("SHR / SAR", () => {
  it("shifts right logically", () => {
    const cpu = makeCPU();
    runProgram(
      cpu,
      `MOV AL, 81h
SHR AL, 1
HLT`,
    );
    expect(cpu.registers.al).toBe(0x40);
    expect(cpu.flags.CF).toBe(true);
    expect(cpu.flags.OF).toBe(true); // original MSB was 1
  });

  it("preserves the sign arithmetically", () => {
    const cpu = makeCPU();
    runProgram(
      cpu,
      `MOV AL, 80h
SAR AL, 1
HLT`,
    );
    expect(cpu.registers.al).toBe(0xc0);
    expect(cpu.flags.CF).toBe(false);
    expect(cpu.flags.OF).toBe(false);
  });
});

// ─── Rotates ─────────────────────────────────────────────────────────────────

describe("ROL / ROR", () => {
  it("rotates left wrapping the MSB into LSB", () => {
    const cpu = makeCPU();
    runProgram(
      cpu,
      `MOV AL, 80h
ROL AL, 1
HLT`,
    );
    expect(cpu.registers.al).toBe(1);
    expect(cpu.flags.CF).toBe(true);
    expect(cpu.flags.OF).toBe(true);
  });

  it("rotates right wrapping the LSB into MSB", () => {
    const cpu = makeCPU();
    runProgram(
      cpu,
      `MOV AL, 1
ROR AL, 1
HLT`,
    );
    expect(cpu.registers.al).toBe(0x80);
    expect(cpu.flags.CF).toBe(true);
  });
});

describe("RCL / RCR", () => {
  it("rotates through carry left (9-bit)", () => {
    const cpu = makeCPU();
    runProgram(
      cpu,
      `STC
MOV AL, 80h
RCL AL, 1
HLT`,
    );
    // 9-bit value 1_10000000b << 1 = 1_00000001b
    expect(cpu.registers.al).toBe(1);
    expect(cpu.flags.CF).toBe(true);
  });

  it("rotates through carry right (9-bit)", () => {
    const cpu = makeCPU();
    runProgram(
      cpu,
      `STC
MOV AL, 1
RCR AL, 1
HLT`,
    );
    // 9-bit value 1_00000001b >> 1 = 0_10000000b
    expect(cpu.registers.al).toBe(0x80);
    expect(cpu.flags.CF).toBe(true);
  });
});

// ─── Flag ops ────────────────────────────────────────────────────────────────

describe("Flag set/clear instructions", () => {
  it("CLC/STC/CMC toggle carry", () => {
    const cpu = makeCPU();
    runProgram(
      cpu,
      `CLC
STC
CMC
CMC
HLT`,
    );
    expect(cpu.flags.CF).toBe(true);
  });

  it("CLD/STD control direction", () => {
    const cpu = makeCPU();
    runProgram(
      cpu,
      `STD
HLT`,
    );
    expect(cpu.flags.DF).toBe(true);

    const other = makeCPU();
    runProgram(
      other,
      `STD
CLD
HLT`,
    );
    expect(other.flags.DF).toBe(false);
  });
});

// ─── Control flow ────────────────────────────────────────────────────────────

describe("Conditional jumps", () => {
  it("JE/JNE react to equality", () => {
    const cpu = makeCPU();
    runProgram(
      cpu,
      `MOV AX, 5
CMP AX, 5
JE equal
MOV BX, 1
JMP done
equal:
MOV BX, 2
done:
HLT`,
    );
    expect(cpu.registers.bx).toBe(2);
  });

  it("unsigned jumps JA/JB use CF/ZF", () => {
    const cpu = makeCPU();
    runProgram(
      cpu,
      `MOV AX, 0FFFFh
CMP AX, 1
JA above
MOV BX, 0
JMP done
above:
MOV BX, 1
done:
HLT`,
    );
    expect(cpu.registers.bx).toBe(1); // 65535 > 1 unsigned
  });

  it("signed jumps JL/JG use SF vs OF", () => {
    const cpu = makeCPU();
    runProgram(
      cpu,
      `MOV AX, 0FFFBh
CMP AX, 5
JL less
MOV BX, 0
JMP done
less:
MOV BX, 1
done:
HLT`,
    );
    expect(cpu.registers.bx).toBe(1); // -5 < 5 signed
  });

  it("supports aliases (JZ/JNC)", () => {
    const cpu = makeCPU();
    runProgram(
      cpu,
      `MOV AL, 3
SUB AL, 3
JZ isZero
MOV BL, 0
JMP d1
isZero:
MOV BL, 1
d1:
MOV AL, 3
SUB AL, 1
JNC noCarry
MOV CL, 1
JMP d2
noCarry:
MOV CL, 2
d2:
HLT`,
    );
    expect(cpu.registers.bl).toBe(1);
    expect(cpu.registers.cl).toBe(2);
  });
});

describe("JCXZ and LOOP family", () => {
  it("JCXZ jumps when CX is zero", () => {
    const cpu = makeCPU();
    runProgram(
      cpu,
      `MOV CX, 0
JCXZ wasZero
MOV BX, 0
JMP done
wasZero:
MOV BX, 1
done:
HLT`,
    );
    expect(cpu.registers.bx).toBe(1);
  });

  it("LOOP repeats the body CX times", () => {
    const cpu = makeCPU();
    runProgram(
      cpu,
      `MOV CX, 5
XOR AX, AX
top:
INC AX
LOOP top
HLT`,
    );
    expect(cpu.registers.ax).toBe(5);
    expect(cpu.registers.cx).toBe(0);
  });

  it("LOOPE loops fully while ZF stays set", () => {
    const cpu = makeCPU();
    runProgram(
      cpu,
      `MOV CX, 3
XOR AX, AX
top:
INC AX
XOR BX, BX
LOOPE top
HLT`,
    );
    expect(cpu.registers.ax).toBe(3);
    expect(cpu.registers.cx).toBe(0);
  });

  it("LOOPE exits immediately when ZF is clear", () => {
    const cpu = makeCPU();
    runProgram(
      cpu,
      `MOV CX, 5
OR AX, 1
top:
INC AX
LOOPE top
HLT`,
    );
    // ZF=0 from the OR; body runs once then LOOPE exits (AX=2, CX=4)
    expect(cpu.registers.ax).toBe(2);
    expect(cpu.registers.cx).toBe(4);
  });
});

describe("CALL / RET", () => {
  it("calls a subroutine and returns", () => {
    const cpu = makeCPU();
    runProgram(
      cpu,
      `ORG 100h
start:
    MOV AX, 1
    CALL addTen
    MOV BX, 2
    HLT
addTen:
    ADD AX, 10
    RET`,
    );
    expect(cpu.registers.ax).toBe(11);
    expect(cpu.registers.bx).toBe(2);
  });

  it("supports recursion (factorial of 5 = 120)", () => {
    const cpu = makeCPU();
    runProgram(
      cpu,
      `ORG 100h
    MOV AX, 5
    CALL FACT
    HLT
FACT:
    CMP AX, 1
    JLE baseCase
    PUSH AX
    DEC AX
    CALL FACT
    POP BX
    MUL BL
    RET
baseCase:
    MOV AX, 1
    RET`,
    );
    expect(cpu.registers.ax).toBe(120);
  });

  it("RET n releases stack arguments", () => {
    const cpu = makeCPU();
    const spBefore = cpu.registers.sp;
    runProgram(
      cpu,
      `ORG 100h
    CALL sub
    HLT
sub:
    RET 4`,
    );
    expect(cpu.status).toBe("halted");
    // CALL pushed a return IP (SP-2), RET popped it (SP+2), then RET 4
    // released 4 more bytes of arguments (all mod 0x10000, SP wraps)
    expect(cpu.registers.sp).toBe((spBefore + 4) % 0x10000);
  });
});

describe("INT / INTO", () => {
  it("prints a character onto the emulator screen via INT 21h AH=02h", () => {
    const cpu = makeCPU();
    runProgram(
      cpu,
      `MOV DL, 'A'
MOV AH, 02h
INT 21h
HLT`,
    );
    expect(cpu.screen.getText()).toContain("A");
    expect(cpu.registers.al).toBe(0x41); // AL = DL after the call
  });

  it("prints a $-terminated string onto the screen via INT 21h AH=09h", () => {
    const cpu = makeCPU();
    runProgram(
      cpu,
      `LEA DX, msg
MOV AH, 09h
INT 21h
HLT
msg DB 'Hi!$'`,
    );
    expect(cpu.screen.getText()).toContain("Hi!");
  });

  it("leaves SP balanced after INT (handler IRETs internally)", () => {
    const cpu = makeCPU();
    const spBefore = cpu.registers.sp;
    runProgram(
      cpu,
      `MOV DL, 'A'
MOV AH, 02h
INT 21h
HLT`,
    );
    expect(cpu.registers.sp).toBe(spBefore);
  });

  it("INTO does nothing when OF=0", () => {
    const cpu = makeCPU();
    runProgram(
      cpu,
      `MOV AL, 1
ADD AL, 2
INTO
HLT`,
    );
    expect(cpu.status).toBe("halted");
    expect(cpu.messages.join(" ")).not.toMatch(/overflow/i);
  });

  it("INTO halts when OF=1", () => {
    const cpu = makeCPU();
    runProgram(
      cpu,
      `MOV AL, 7Fh
ADD AL, 1
INTO
HLT`,
    );
    expect(cpu.status).toBe("halted");
    expect(cpu.messages.join(" ")).toMatch(/overflow|Unhandled/i);
  });
});
