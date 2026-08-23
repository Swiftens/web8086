import { describe, it, expect } from "vitest";
import { Assembler, FLAT_SEGMENT_BASE } from "../Assembler";
import { makeCPU, runProgram } from "./helpers";

// ── PROC / ENDP ──────────────────────────────────────────────────────────────

describe("PROC / ENDP", () => {
  it("makes the proc name callable via CALL", () => {
    const cpu = makeCPU();
    runProgram(
      cpu,
      `ORG 100h
    CALL addTen
    MOV BX, 7
    HLT

addTen PROC
    ADD AX, 10
    RET
addTen ENDP`,
    );
    expect(cpu.registers.ax).toBe(10);
    expect(cpu.registers.bx).toBe(7);
  });

  it("supports NEAR explicitly and multiple procs", () => {
    const cpu = makeCPU();
    runProgram(
      cpu,
      `ORG 100h
    CALL outer
    HLT

outer PROC NEAR
    MOV AX, 1
    CALL inner
    ADD AX, 100
    RET
outer ENDP

inner PROC
    MOV BX, 2
    RET
inner ENDP`,
    );
    expect(cpu.registers.ax).toBe(101);
    expect(cpu.registers.bx).toBe(2);
  });

  it("rewrites RET to RETF inside a FAR proc (parse level)", () => {
    const prog = Assembler.parse(
      `p PROC FAR
RET
p ENDP`,
    );
    expect(prog.instructions[0]?.mnemonic).toBe("RETF");
  });

  it("keeps RET near inside a plain proc", () => {
    const prog = Assembler.parse(
      `p PROC
RET
p ENDP`,
    );
    expect(prog.instructions[0]?.mnemonic).toBe("RET");
  });

  it("errors on nested PROC", () => {
    const cpu = makeCPU();
    cpu.compile(
      `a PROC
b PROC
b ENDP
a ENDP`,
    );
    expect(cpu.status).toBe("error");
    expect(cpu.messages.join(" ")).toMatch(/Nested PROC/);
  });

  it("errors on ENDP without matching PROC", () => {
    const cpu = makeCPU();
    cpu.compile("orphan ENDP");
    expect(cpu.status).toBe("error");
    expect(cpu.messages.join(" ")).toMatch(/ENDP without matching PROC/);
  });
});

// ── .MODEL / .STACK / .DATA / .CODE ──────────────────────────────────────────

describe(".MODEL / .STACK / .DATA / .CODE", () => {
  it("accepts a valid model and rejects invalid ones", () => {
    const prog = Assembler.parse(".MODEL SMALL");
    expect(prog.model).toBe("SMALL");
    expect(prog.errors).toHaveLength(0);

    const bad = Assembler.parse(".MODEL GIGANTIC");
    expect(bad.model).toBeNull();
    expect(bad.errors.length).toBeGreaterThan(0);
  });

  it("initializes SP from .STACK size", () => {
    const cpu = makeCPU();
    cpu.compile(`.MODEL SMALL
.STACK 200h
.CODE
MAIN PROC
MOV AX, 1
MAIN ENDP
END MAIN`);
    // The EXE-style entry point pre-pushes the termination stub address,
    // so SP sits one word below the declared stack top
    expect(cpu.registers.sp).toBe(0x200 - 2);
  });

  it("defaults .STACK to 1 KB when no size given", () => {
    const prog = Assembler.parse(".STACK");
    expect(prog.stackSize).toBe(0x400);
  });

  it("keeps COM-style SP when no .STACK is present", () => {
    const cpu = makeCPU();
    cpu.compile(`MOV AX, 5
HLT`);
    expect(cpu.registers.sp).toBe(0xfffe);
  });
});

// ── END ──────────────────────────────────────────────────────────────────────

describe("END directive", () => {
  it("starts execution at the END label", () => {
    const cpu = makeCPU();
    runProgram(
      cpu,
      `ORG 100h
skipped:
    MOV AX, 9999h   ; must never execute

start:
    MOV AX, 42h
    HLT

END start`,
    );
    expect(cpu.registers.ax).toBe(0x42);
  });

  it("ignores everything after END", () => {
    const prog = Assembler.parse(
      `NOP
END
GARBAGE AX
MORE JUNK`,
    );
    expect(prog.instructions).toHaveLength(1);
    expect(prog.errors).toHaveLength(0);
  });

  it("errors on an unknown END label", () => {
    const cpu = makeCPU();
    cpu.compile(`NOP
END nowhere`);
    expect(cpu.status).toBe("error");
    expect(cpu.messages.join(" ")).toMatch(/not defined/);
  });
});

// ── Constants: EQU, @DATA, segment names, OFFSET ─────────────────────────────

describe("Constants", () => {
  it("resolves EQU constants in operands", () => {
    const cpu = makeCPU();
    runProgram(
      cpu,
      `MY_CONST EQU 1234h
MOV AX, MY_CONST
HLT`,
    );
    expect(cpu.registers.ax).toBe(0x1234);
  });

  it("provides built-in @DATA/@CODE equates", () => {
    const prog = Assembler.parse("NOP");
    expect(prog.equates.get("@DATA")).toBe(FLAT_SEGMENT_BASE);
    expect(prog.equates.get("@CODE")).toBe(FLAT_SEGMENT_BASE);

    const cpu = makeCPU();
    runProgram(
      cpu,
      `MOV AX, @DATA
HLT`,
    );
    expect(cpu.registers.ax).toBe(FLAT_SEGMENT_BASE);
  });

  it("resolves SEGMENT names as immediates", () => {
    const cpu = makeCPU();
    runProgram(
      cpu,
      `DATA SEGMENT
v DW 55h
DATA ENDS

CODE SEGMENT
ASSUME CS:CODE, DS:DATA
    MOV AX, DATA
    MOV DS, AX
    MOV BX, v
    HLT
CODE ENDS`,
    );
    expect(cpu.registers.ds).toBe(FLAT_SEGMENT_BASE);
    expect(cpu.registers.bx).toBe(0x55);
  });

  it("supports the OFFSET operator for data and code labels", () => {
    const cpu = makeCPU();
    runProgram(
      cpu,
      `ORG 100h
    LEA SI, msg
    MOV DX, OFFSET msg
    CMP SI, DX
    JNE fail
    MOV AL, 'Y'
    JMP done
fail:
    MOV AL, 'N'
done:
    HLT
msg DB 'Hi$'`,
    );
    expect(cpu.registers.al).toBe(0x59); // 'Y'
  });
});

// ── Full EXE-style template ──────────────────────────────────────────────────

describe("EXE-style template end-to-end", () => {
  it("runs the classic emu8086 template cleanly", () => {
    const cpu = makeCPU();
    runProgram(
      cpu,
      `.MODEL SMALL
.STACK 200h

.DATA
    msg DB 'Hello, World!$'

.CODE
MAIN PROC
    MOV AX, @DATA
    MOV DS, AX
    LEA DX, msg
    MOV AH, 09h
    INT 21h
    RET
MAIN ENDP

END MAIN`,
    );
    expect(cpu.screen.getText()).toContain("Hello, World!");
    expect(cpu.status).toBe("halted");
    // RET consumed the pre-pushed stub address: SP back to stack top
    expect(cpu.registers.sp).toBe(0x200);
  });

  it("supports data declared before code with forward references", () => {
    const cpu = makeCPU();
    runProgram(
      cpu,
      `.MODEL SMALL
.DATA
    first DB 11h
    second DW 2233h
.CODE
START:
    MOV AL, first
    MOV BL, AL
    MOV AX, second
    HLT
END START`,
    );
    expect(cpu.registers.bl).toBe(0x11);
    expect(cpu.registers.ax).toBe(0x2233);
  });

  it("tolerates processor directives and emu8086 pragmas", () => {
    const cpu = makeCPU();
    runProgram(
      cpu,
      `.8086
#make_COM#
ORG 100h
    MOV AX, 1
    HLT`,
    );
    expect(cpu.registers.ax).toBe(1);
    expect(cpu.status).toBe("halted");
  });
});
