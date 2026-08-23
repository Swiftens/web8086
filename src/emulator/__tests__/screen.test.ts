import { describe, it, expect } from "vitest";
import { Screen, CGA_COLORS, VGA_COLORS } from "../Screen";
import { makeCPU, runProgram } from "./helpers";

// ── Screen class ─────────────────────────────────────────────────────────────

describe("Screen basics", () => {
  it("defaults to mode 03h (80x25 text) with a black screen", () => {
    const s = new Screen();
    expect(s.mode).toBe(0x03);
    expect(s.cols).toBe(80);
    expect(s.rows).toBe(25);
    expect(s.isTextMode).toBe(true);
    // All cells blank with black background (attribute 07h)
    const cell = s.getCell(0, 0);
    expect(cell.charCode).toBe(0x20);
    expect(cell.attribute).toBe(0x07);
    expect((cell.attribute >> 4) & 0x07).toBe(0); // black background
  });

  it("rejects unsupported video modes", () => {
    const s = new Screen();
    expect(() => s.setMode(0x99)).toThrow(/Unsupported video mode/);
  });

  it("switches to graphics mode and back", () => {
    const s = new Screen();
    s.setMode(0x13);
    expect(s.isTextMode).toBe(false);
    expect(s.getPixel(10, 20)).toBe(0);

    s.setPixel(10, 20, 0x0c);
    expect(s.getPixel(10, 20)).toBe(0x0c);

    s.setMode(0x03);
    expect(s.isTextMode).toBe(true);
    expect(s.cols).toBe(80);
  });

  it("provides the CGA 16-color table and VGA palette", () => {
    expect(CGA_COLORS[0]).toEqual([0, 0, 0]); // black
    expect(CGA_COLORS[4]).toEqual([0xaa, 0x00, 0x00]); // red
    expect(CGA_COLORS[15]).toEqual([0xff, 0xff, 0xff]); // white
    expect(VGA_COLORS).toHaveLength(256);
    expect(VGA_COLORS[0]).toEqual([0, 0, 0]);
  });
});

describe("Teletype output", () => {
  it("writes characters at the cursor and advances", () => {
    const s = new Screen();
    for (const ch of "Hi!") s.teletype(ch.charCodeAt(0));
    expect(s.getText()).toContain("Hi!");
    const pos = s.getCursorPos();
    expect(pos.row).toBe(0);
    expect(pos.col).toBe(3);
  });

  it("handles CR/LF and scrolls at the bottom of the screen", () => {
    const s = new Screen();
    // Fill all rows with line numbers via CR/LF teletype
    for (let r = 0; r < s.rows; r++) {
      for (const ch of `L${r}`) s.teletype(ch.charCodeAt(0));
      s.teletype(0x0d); // CR
      s.teletype(0x0a); // LF
    }
    // Scrolled: first line gone, last written line moved up from the bottom
    const text = s.getText();
    expect(text).not.toContain("L0");
    expect(text).toContain(`L${s.rows - 1}`);
    expect(s.getCursorPos().row).toBe(s.rows - 1);
  });

  it("wraps long lines onto the next row", () => {
    const s = new Screen();
    for (let i = 0; i < s.cols + 3; i++) s.teletype(0x41 + (i % 26)); // 'A'..
    const pos = s.getCursorPos();
    expect(pos.row).toBe(1);
    expect(pos.col).toBe(3);
  });

  it("handles backspace and tab", () => {
    const s = new Screen();
    s.teletype(0x41); // A
    s.teletype(0x42); // B
    s.teletype(0x08); // backspace -> cursor on B
    s.teletype(0x58); // X overwrites B
    expect(s.getText()).toContain("AX");
    s.teletype(0x09); // tab -> col 8
    expect(s.getCursorPos().col).toBe(8);
  });
});

describe("Cursor control", () => {
  it("sets position per page", () => {
    const s = new Screen();
    s.setCursorPos(5, 10, 0);
    s.setCursorPos(2, 3, 1);
    expect(s.getCursorPos(0)).toEqual({ row: 5, col: 10 });
    expect(s.getCursorPos(1)).toEqual({ row: 2, col: 3 });
  });

  it("clamps out-of-range positions", () => {
    const s = new Screen();
    s.setCursorPos(100, 200);
    expect(s.getCursorPos()).toEqual({ row: 24, col: 79 });
  });

  it("hides the cursor when bit 5 of CH is set (AH=01h)", () => {
    const s = new Screen();
    s.setCursorShape(32, 7); // CH=32 sets bit 5 -> hidden
    expect(s.getCursorShape().visible).toBe(false);
    s.setCursorShape(6, 7);
    expect(s.getCursorShape().visible).toBe(true);
  });
});

describe("Character writes (AH=09h / AH=0Ah)", () => {
  it("writes char+attr CX times without moving the cursor", () => {
    const s = new Screen();
    s.writeCharAt(0, 0, 0x41, 0x1e, 5); // 'A' yellow-on-blue x5
    for (let c = 0; c < 5; c++) {
      const cell = s.getCell(0, c);
      expect(cell.charCode).toBe(0x41);
      expect(cell.attribute).toBe(0x1e);
    }
    expect(s.getCursorPos()).toEqual({ row: 0, col: 0 });
  });

  it("keeps the existing attribute when attr is null (AH=0Ah)", () => {
    const s = new Screen();
    s.writeCharAt(0, 0, 0x41, 0x1e, 1);
    s.writeCharAt(0, 0, 0x42, null, 1);
    const cell = s.getCell(0, 0);
    expect(cell.charCode).toBe(0x42);
    expect(cell.attribute).toBe(0x1e); // unchanged
  });

  it("wraps writes across row ends", () => {
    const s = new Screen();
    s.writeCharAt(0, 78, 0x41, 0x07, 5); // last 2 cols of row 0 + 3 of row 1
    expect(s.getCell(0, 79).charCode).toBe(0x41);
    expect(s.getCell(1, 0).charCode).toBe(0x41);
    expect(s.getCell(1, 2).charCode).toBe(0x41);
  });
});

describe("Window scrolling (AH=06h / AH=07h)", () => {
  it("scrolls a window up, filling exposed lines with blanks", () => {
    const s = new Screen();
    // Write markers in rows 0..3 within columns 0..9
    for (let r = 0; r <= 3; r++) {
      s.writeCharAt(r, 0, 0x30 + r, 0x07, 10); // '0'+r x10
    }
    s.scrollWindow("up", 1, 0x70, 0, 0, 9, 3);
    // Row 0 now holds what was row 1; row 3 is blank-filled with attr 70h
    expect(s.getText()).toContain("1111111111");
    expect(s.getCell(3, 0)).toEqual({ charCode: 0x20, attribute: 0x70 });
    // Outside the window is untouched
    expect(s.getCell(4, 0).charCode).toBe(0x20);
  });

  it("clears the window when lines = 0", () => {
    const s = new Screen();
    s.writeCharAt(2, 2, 0x41, 0x07, 3);
    s.scrollWindow("up", 0, 0x07, 0, 0, 79, 24);
    expect(s.getText()).not.toContain("AAA");
  });

  it("scrolls down", () => {
    const s = new Screen();
    s.writeCharAt(0, 0, 0x41, 0x07, 3); // "AAA" at top
    s.scrollWindow("down", 1, 0x07, 0, 0, 79, 5);
    expect(s.getCell(0, 0).charCode).toBe(0x20);
    expect(s.getCell(1, 0).charCode).toBe(0x41);
  });
});

describe("Pages", () => {
  it("keeps page contents isolated and switches the active page", () => {
    const s = new Screen();
    s.selectPage(0);
    s.teletype(0x41); // 'A' on page 0
    s.selectPage(1);
    s.teletype(0x42); // 'B' on page 1
    expect(s.getText(0)).toContain("A");
    expect(s.getText(1)).toContain("B");
    expect(s.getText(0)).not.toContain("B");
  });
});

// ── CPU interrupt integration ────────────────────────────────────────────────

describe("INT 10h video services through the CPU", () => {
  it("teletypes characters (AH=0Eh)", () => {
    const cpu = makeCPU();
    runProgram(
      cpu,
      `MOV AL, 'O'
MOV AH, 0Eh
INT 10h
HLT`,
    );
    expect(cpu.screen.getText()).toContain("O");
  });

  it("positions the cursor then writes char+attr (AH=02h + AH=09h)", () => {
    const cpu = makeCPU();
    runProgram(
      cpu,
      `MOV DH, 10     ; row 10
MOV DL, 20     ; col 20
MOV BH, 0      ; page 0
MOV AH, 02h
INT 10h        ; set cursor position
MOV AL, '@'
MOV BL, 1Eh    ; yellow on blue
MOV CX, 3      ; write 3 times
MOV AH, 09h
INT 10h
HLT`,
    );
    const cell = cpu.screen.getCell(10, 21);
    expect(cell.charCode).toBe(0x40);
    expect(cell.attribute).toBe(0x1e);
    expect(cpu.screen.getCursorPos()).toEqual({ row: 10, col: 20 }); // unmoved
  });

  it("reads back the cursor position (AH=03h)", () => {
    const cpu = makeCPU();
    runProgram(
      cpu,
      `MOV DH, 7
MOV DL, 9
MOV BH, 0
MOV AH, 02h
INT 10h
MOV BH, 0
MOV AH, 03h
INT 10h
HLT`,
    );
    expect(cpu.registers.dh).toBe(7);
    expect(cpu.registers.dl).toBe(9);
  });

  it("switches to graphics mode and plots pixels (AH=00h + AH=0Ch/0Dh)", () => {
    const cpu = makeCPU();
    runProgram(
      cpu,
      `MOV AL, 13h
MOV AH, 0
INT 10h         ; set graphics mode 13h
MOV AL, 1100b   ; light red
MOV CX, 10
MOV DX, 20
MOV AH, 0Ch
INT 10h         ; plot pixel
MOV AH, 0Dh
INT 10h         ; read pixel back
HLT`,
    );
    expect(cpu.screen.mode).toBe(0x13);
    expect(cpu.screen.isTextMode).toBe(false);
    expect(cpu.registers.al).toBe(0x0c); // pixel color read back
  });

  it("reports the equipment list with 80x25 color video (INT 11h)", () => {
    const cpu = makeCPU();
    runProgram(
      cpu,
      `INT 11h
HLT`,
    );
    expect(cpu.registers.ax).toBe(0x0020);
  });

  it("writes strings with attributes (AH=13h)", () => {
    const cpu = makeCPU();
    runProgram(
      cpu,
      `.MODEL SMALL
.DATA
str1 DB 'WELCOME'
.CODE
MAIN PROC
    MOV AX, @DATA
    MOV DS, AX
    PUSH CS
    POP ES
    MOV BP, OFFSET str1
    MOV AL, 1          ; update cursor, chars only
    MOV BH, 0
    MOV BL, 4Eh        ; yellow on red
    MOV CX, 7
    MOV DL, 10
    MOV DH, 5
    MOV AH, 13h
    INT 10h
    HLT
MAIN ENDP
END MAIN`,
    );
    const text = cpu.screen.getText();
    expect(text).toContain("WELCOME");
    const cell = cpu.screen.getCell(5, 11); // second character
    expect(cell.charCode).toBe(0x45); // 'E'
    expect(cell.attribute).toBe(0x4e);
  });
});
