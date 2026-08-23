import { describe, it, expect } from "vitest";
import { makeCPU } from "./helpers";
import type { CPU } from "../CPU";

/** Compile then step until halted/error/waiting or maxSteps */
function runUntilStop(cpu: CPU, source: string, maxSteps = 5000): void {
  if (!cpu.compile(source)) {
    throw new Error("Compilation failed: " + cpu.messages.join(" | "));
  }
  let steps = 0;
  while (
    cpu.status !== "halted" &&
    cpu.status !== "error" &&
    !cpu.isWaitingForKey &&
    steps < maxSteps
  ) {
    if (!cpu.step()) break;
    steps++;
  }
}

/** Step a waiting program until it halts or stops waiting */
function finish(cpu: CPU, guard = 40): void {
  let steps = 0;
  while (cpu.status !== "halted" && !cpu.isWaitingForKey && steps < guard) {
    cpu.step();
    steps++;
  }
}

// ── BIOS misc ────────────────────────────────────────────────────────────────

describe("INT 12h / INT 11h", () => {
  it("reports conventional memory size (640 KB)", () => {
    const cpu = makeCPU();
    runUntilStop(
      cpu,
      `INT 12h
HLT`,
    );
    expect(cpu.registers.ax).toBe(640);
  });
});

describe("INT 15h AH=86h wait", () => {
  it("clears carry after the timed wait", () => {
    const cpu = makeCPU();
    runUntilStop(
      cpu,
      `MOV CX, 0
MOV DX, 1000     ; ~1 ms
STC              ; ensure CF starts set
MOV AH, 86h
INT 15h
HLT`,
    );
    expect(cpu.flags.CF).toBe(false);
  });
});

describe("INT 19h reboot", () => {
  it("stops execution", () => {
    const cpu = makeCPU();
    runUntilStop(
      cpu,
      `MOV AX, 5
INT 19h
MOV BX, 9`,
    );
    expect(cpu.status).toBe("halted");
    expect(cpu.messages.join(" ")).toMatch(/Reboot/i);
  });
});

describe("INT 1Ah get time", () => {
  it("returns plausible clock ticks", () => {
    const cpu = makeCPU();
    runUntilStop(
      cpu,
      `MOV AH, 0
INT 1Ah
HLT`,
    );
    const ticks = cpu.registers.cx * 0x10000 + cpu.registers.dx;
    expect(ticks).toBeGreaterThan(0);
    expect(ticks).toBeLessThan(0x1800b0); // under one day of ticks
  });
});

describe("INT 20h exit", () => {
  it("halts the program", () => {
    const cpu = makeCPU();
    runUntilStop(
      cpu,
      `MOV AX, 3
INT 20h
MOV BX, 4`,
    );
    expect(cpu.status).toBe("halted");
  });
});

// ── INT 13h disk ─────────────────────────────────────────────────────────────

describe("INT 13h disk services", () => {
  it("resets the disk system successfully", () => {
    const cpu = makeCPU();
    runUntilStop(
      cpu,
      `STC
MOV AH, 0
MOV DL, 0
INT 13h
HLT`,
    );
    expect(cpu.flags.CF).toBe(false);
    expect(cpu.registers.ah).toBe(0);
  });

  it("writes then reads back sectors (round trip)", () => {
    const cpu = makeCPU();
    runUntilStop(
      cpu,
      `.MODEL SMALL
.DATA
pattern DB 512 DUP(5Ah)
.CODE
MAIN PROC
    MOV AX, @DATA
    MOV DS, AX
    MOV ES, AX
    LEA BX, pattern
    MOV AL, 1        ; 1 sector
    MOV CH, 0        ; cylinder 0
    MOV CL, 1        ; sector 1
    MOV DH, 0        ; head 0
    MOV DL, 0        ; drive A
    MOV AH, 03h      ; write
    INT 13h
    JC failed
    MOV SI, 1        ; success marker
    JMP done
failed:
    MOV SI, 0
done:
    HLT
MAIN ENDP
END MAIN`,
    );
    expect(cpu.registers.si).toBe(1);
    expect(cpu.flags.CF).toBe(false);
    expect(cpu.registers.ah).toBe(0);
    expect(cpu.registers.al).toBe(1);

    // Read it back into a different area and verify bytes
    runUntilStop(
      cpu,
      `.MODEL SMALL
.DATA
pattern DB 512 DUP(5Ah)
buffer DB 512 DUP(?)
.CODE
MAIN PROC
    MOV AX, @DATA
    MOV DS, AX
    MOV ES, AX
    LEA BX, buffer
    MOV AL, 1
    MOV CH, 0
    MOV CL, 1
    MOV DH, 0
    MOV DL, 0
    MOV AH, 02h
    INT 13h
    MOV AL, buffer[0]
    MOV BL, buffer[511]
    HLT
MAIN ENDP
END MAIN`,
    );
    expect(cpu.registers.al).toBe(0x5a);
    expect(cpu.registers.bl).toBe(0x5a);
  });

  it("fails with CF set when reading past the disk", () => {
    const cpu = makeCPU();
    runUntilStop(
      cpu,
      `MOV AL, 99      ; way too many sectors
MOV CH, 79      ; last cylinder
MOV CL, 18      ; last sector
MOV DH, 1       ; last head
MOV DL, 0
MOV AH, 02h
INT 13h
HLT`,
    );
    expect(cpu.flags.CF).toBe(true);
  });
});

// ── INT 16h keyboard ─────────────────────────────────────────────────────────

describe("INT 16h keyboard services", () => {
  it("waits for a key with AH=00h, then returns scan+ASCII", () => {
    const cpu = makeCPU();
    runUntilStop(
      cpu,
      `MOV AH, 0
INT 16h
MOV BL, AL
HLT`,
    );
    expect(cpu.isWaitingForKey).toBe(true);

    cpu.injectKey(0x1e, 0x61); // 'a'
    finish(cpu);
    expect(cpu.registers.ah).toBe(0x1e); // scan code
    expect(cpu.registers.bl).toBe(0x61); // ASCII 'a'
  });

  it("AH=01h peeks without removing the key", () => {
    const cpu = makeCPU();
    cpu.compile(`MOV AH, 1
INT 16h
MOV BL, AL
MOV AH, 1
INT 16h
MOV CL, AL
HLT`);
    cpu.keyboard.push(0x39, 0x20); // pushed after compile (compile flushes)
    for (let i = 0; i < 10 && cpu.status !== "halted"; i++) cpu.step();
    expect(cpu.flags.ZF).toBe(false);
    expect(cpu.registers.bl).toBe(0x20);
    expect(cpu.registers.cl).toBe(0x20); // still there on second check
  });

  it("sets ZF when no key is available (AH=01h)", () => {
    const cpu = makeCPU();
    runUntilStop(
      cpu,
      `OR AX, 1        ; clear ZF first
MOV AH, 1
INT 16h
HLT`,
    );
    expect(cpu.flags.ZF).toBe(true);
  });
});

// ── INT 21h additions ────────────────────────────────────────────────────────

describe("INT 21h character input", () => {
  it("AH=01h reads with echo onto the screen", () => {
    const cpu = makeCPU();
    runUntilStop(
      cpu,
      `MOV AH, 1
INT 21h
HLT`,
    );
    expect(cpu.isWaitingForKey).toBe(true);
    cpu.injectKey(0x30, 0x58); // 'X'
    finish(cpu);
    expect(cpu.registers.al).toBe(0x58);
    expect(cpu.screen.getText()).toContain("X"); // echoed
  });

  it("AH=07h reads without echo", () => {
    const cpu = makeCPU();
    runUntilStop(
      cpu,
      `MOV AH, 7
INT 21h
HLT`,
    );
    cpu.injectKey(0x30, 0x51); // 'Q'
    finish(cpu);
    expect(cpu.registers.al).toBe(0x51);
    expect(cpu.screen.getText()).not.toContain("Q"); // not echoed
  });

  it("AH=0Ah builds the documented buffered-line layout", () => {
    const cpu = makeCPU();
    runUntilStop(
      cpu,
      `ORG 100h
    LEA DX, buf
    MOV AH, 0Ah
    INT 21h
    HLT
buf DB 5, ?, 5 DUP(?)`,
    );
    // Type "AB" then Enter; each step processes one buffered keystroke,
    // then HLT finishes the run
    cpu.injectKey(0x30, 0x41); // A
    cpu.injectKey(0x31, 0x42); // B
    cpu.injectKey(0x1c, 0x0d); // Enter
    for (let i = 0; i < 10 && cpu.status !== "halted"; i++) cpu.step();
    const off = cpu.getDataLabelOffset("BUF") ?? 0;
    const base = cpu.registers.ds << 4;
    expect(cpu.memory.read8(base + off)).toBe(5); // max unchanged
    expect(cpu.memory.read8(base + off + 1)).toBe(2); // chars read
    expect(cpu.memory.read8(base + off + 2)).toBe(0x41); // 'A'
    expect(cpu.memory.read8(base + off + 3)).toBe(0x42); // 'B'
    expect(cpu.memory.read8(base + off + 4)).toBe(0x0d); // CR terminator
  });

  it("AH=0Bh reports keyboard status", () => {
    const cpu = makeCPU();
    runUntilStop(
      cpu,
      `MOV AH, 0Bh
INT 21h
HLT`,
    );
    expect(cpu.registers.al).toBe(0x00); // nothing typed

    const cpu2 = makeCPU();
    cpu2.compile(`MOV AH, 0Bh
INT 21h
HLT`);
    cpu2.keyboard.push(0x39, 0x20); // pushed after compile (compile flushes)
    for (let i = 0; i < 5 && cpu2.status !== "halted"; i++) cpu2.step();
    expect(cpu2.registers.al).toBe(0xff);
  });

  it("AH=0Ch flushes the buffer before reading", () => {
    const cpu = makeCPU();
    cpu.keyboard.push(0x02, 0x31); // stale key
    runUntilStop(
      cpu,
      `MOV AH, 0Ch
MOV AL, 07h
INT 21h
HLT`,
    );
    // Stale key flushed -> now waiting for a fresh key
    expect(cpu.isWaitingForKey).toBe(true);
    cpu.injectKey(0x30, 0x5a); // 'Z'
    finish(cpu);
    expect(cpu.registers.al).toBe(0x5a);
  });
});

describe("INT 21h vectors, drives, date/time", () => {
  it("stores and retrieves interrupt vectors (AH=25h/35h)", () => {
    const cpu = makeCPU();
    runUntilStop(
      cpu,
      `MOV AX, 1234h
MOV DS, AX
MOV DX, 0ABCDh
MOV AL, 66h
MOV AH, 25h
INT 21h          ; vector 66h = 1234h:ABCDh

MOV AH, 35h
MOV AL, 66h
INT 21h
HLT`,
    );
    expect(cpu.registers.bx).toBe(0xabcd);
    expect(cpu.registers.es).toBe(0x1234);
    // Stored in real memory at 0000h:(66h*4)
    expect(cpu.memory.read16(0x66 * 4)).toBe(0xabcd);
    expect(cpu.memory.read16(0x66 * 4 + 2)).toBe(0x1234);
  });

  it("selects and reports the current drive (AH=0Eh/19h)", () => {
    const cpu = makeCPU();
    runUntilStop(
      cpu,
      `MOV DL, 2       ; C:
MOV AH, 0Eh
INT 21h
MOV AH, 19h
INT 21h
HLT`,
    );
    expect(cpu.registers.al).toBe(2); // current drive is now C:
  });

  it("returns a valid system date (AH=2Ah)", () => {
    const cpu = makeCPU();
    runUntilStop(
      cpu,
      `MOV AH, 2Ah
INT 21h
HLT`,
    );
    expect(cpu.registers.cx).toBeGreaterThanOrEqual(1980);
    const month = cpu.registers.dh;
    expect(month).toBeGreaterThanOrEqual(1);
    expect(month).toBeLessThanOrEqual(12);
    const day = cpu.registers.dl;
    expect(day).toBeGreaterThanOrEqual(1);
    expect(day).toBeLessThanOrEqual(31);
  });

  it("returns a valid system time (AH=2Ch)", () => {
    const cpu = makeCPU();
    runUntilStop(
      cpu,
      `MOV AH, 2Ch
INT 21h
HLT`,
    );
    expect(cpu.registers.ch).toBeLessThanOrEqual(23);
    expect(cpu.registers.cl).toBeLessThanOrEqual(59);
    expect(cpu.registers.dh).toBeLessThanOrEqual(59);
  });
});

// ── INT 21h file system ──────────────────────────────────────────────────────

describe("INT 21h file services", () => {
  it("creates, writes, reopens, reads and verifies a file", () => {
    const cpu = makeCPU();
    runUntilStop(
      cpu,
      `.MODEL SMALL
.DATA
fname  DB 'TEST.TXT', 0
wdata  DB 'Hello files!'
rbuf   DB 12 DUP(?)
.CODE
MAIN PROC
    MOV AX, @DATA
    MOV DS, AX

    ; create
    MOV AH, 3Ch
    MOV CX, 0
    LEA DX, fname
    INT 21h
    JC fail
    MOV handle, AX

    ; write 12 bytes
    MOV AH, 40h
    MOV BX, handle
    MOV CX, 12
    LEA DX, wdata
    INT 21h
    CMP AX, 12
    JNE fail

    ; close
    MOV AH, 3Eh
    MOV BX, handle
    INT 21h

    ; reopen read-only
    MOV AH, 3Dh
    MOV AL, 0
    LEA DX, fname
    INT 21h
    JC fail
    MOV handle, AX

    ; seek to start (origin 0, offset 0)
    MOV AH, 42h
    MOV BX, handle
    MOV AL, 0
    MOV CX, 0
    MOV DX, 0
    INT 21h

    ; read 12 bytes
    MOV AH, 3Fh
    MOV BX, handle
    MOV CX, 12
    LEA DX, rbuf
    INT 21h
    CMP AX, 12
    JNE fail

    ; verify first and last byte
    MOV AL, rbuf[0]
    CMP AL, 'H'
    JNE fail
    MOV AL, rbuf[11]
    CMP AL, '!'
    JNE fail

    MOV SI, 1        ; success
    JMP done
fail:
    MOV SI, 0
done:
    HLT

handle DW ?
MAIN ENDP
END MAIN`,
    );
    expect(cpu.registers.si).toBe(1);
    expect(cpu.flags.CF).toBe(false);
  });

  it("sets CF + error code when opening a missing file", () => {
    const cpu = makeCPU();
    runUntilStop(
      cpu,
      `.MODEL SMALL
.DATA
fname DB 'NOPE.TXT', 0
.CODE
MAIN PROC
    MOV AX, @DATA
    MOV DS, AX
    STC                      ; ensure CF starts set
    MOV AH, 3Dh
    MOV AL, 0
    LEA DX, fname
    INT 21h
    HLT
MAIN ENDP
END MAIN`,
    );
    expect(cpu.flags.CF).toBe(true);
    expect(cpu.registers.ax).toBe(2); // file not found
  });

  it("supports mkdir, chdir, getcwd, delete and rename", () => {
    const cpu = makeCPU();
    runUntilStop(
      cpu,
      `.MODEL SMALL
.DATA
dirName  DB 'MYDIR', 0
fileName DB 'NOTE.TXT', 0     ; relative: resolves inside the current dir
newName  DB 'MEMO.TXT', 0
cwdBuf   DB 64 DUP(?)
.CODE
MAIN PROC
    MOV AX, @DATA
    MOV DS, AX

    MOV AH, 39h          ; mkdir MYDIR
    LEA DX, dirName
    INT 21h
    JC fail

    MOV AH, 3Bh          ; chdir MYDIR
    LEA DX, dirName
    INT 21h
    JC fail

    MOV AH, 47h          ; getcwd -> should be "MYDIR"
    MOV DL, 0
    LEA SI, cwdBuf
    INT 21h
    MOV AL, cwdBuf[0]
    CMP AL, 'M'
    JNE fail

    ; create a file inside MYDIR (relative to the new current directory)
    MOV AH, 3Ch
    MOV CX, 0
    LEA DX, fileName
    INT 21h
    JC fail
    MOV BH, AL           ; save handle

    ; rename it
    MOV AH, 56h
    LEA DX, fileName
    LEA DI, newName
    INT 21h
    JC fail

    ; close the renamed file's handle
    MOV AH, 3Eh
    MOV BX, BH
    INT 21h

    ; delete it
    MOV AH, 41h
    LEA DX, newName
    INT 21h
    JC fail

    MOV SI, 1
    JMP done
fail:
    MOV SI, 0
done:
    HLT
MAIN ENDP
END MAIN`,
    );
    expect(cpu.registers.si).toBe(1);
  });
});

// ── INT 33h mouse ────────────────────────────────────────────────────────────

describe("INT 33h mouse driver", () => {
  it("initializes successfully with two buttons", () => {
    const cpu = makeCPU();
    runUntilStop(
      cpu,
      `MOV AX, 0        ; init
INT 33h
HLT`,
    );
    expect(cpu.registers.ax).toBe(0xffff);
    expect(cpu.registers.bx).toBe(2);
  });

  it("reports mouse coordinates scaled x2 in graphics mode", () => {
    const cpu = makeCPU();
    cpu.setMousePosition(80, 50);
    runUntilStop(
      cpu,
      `MOV AL, 13h
MOV AH, 0
INT 10h          ; graphics mode
MOV AX, 0
INT 33h          ; init
MOV AX, 3
INT 33h          ; get status
HLT`,
    );
    expect(cpu.registers.cx).toBe(160); // doubled in graphics mode
    expect(cpu.registers.dx).toBe(100);
  });

  it("show/hide toggles visibility state", () => {
    const cpu = makeCPU();
    runUntilStop(
      cpu,
      `MOV AX, 1
INT 33h          ; show
HLT`,
    );
    expect(cpu.mouse.visible).toBe(true);

    const cpu2 = makeCPU();
    runUntilStop(
      cpu2,
      `MOV AX, 2
INT 33h          ; hide
HLT`,
    );
    expect(cpu2.mouse.visible).toBe(false);
  });
});
