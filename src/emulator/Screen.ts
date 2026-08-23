// ─── Types & palettes ────────────────────────────────────────────────────────

import { toGlyph } from "./cp437";

export type RGBTuple = [number, number, number];

/** Classic CGA/BIOS 16 text colors (attribute nibbles) */
export const CGA_COLORS: RGBTuple[] = [
  [0x00, 0x00, 0x00], // 0 black
  [0x00, 0x00, 0xaa], // 1 blue
  [0x00, 0xaa, 0x00], // 2 green
  [0x00, 0xaa, 0xaa], // 3 cyan
  [0xaa, 0x00, 0x00], // 4 red
  [0xaa, 0x00, 0xaa], // 5 magenta
  [0xaa, 0x55, 0x00], // 6 brown
  [0xaa, 0xaa, 0xaa], // 7 light gray
  [0x55, 0x55, 0x55], // 8 dark gray
  [0x55, 0x55, 0xff], // 9 light blue
  [0x55, 0xff, 0x55], // A light green
  [0x55, 0xff, 0xff], // B light cyan
  [0xff, 0x55, 0x55], // C light red
  [0xff, 0x55, 0xff], // D light magenta
  [0xff, 0xff, 0x55], // E yellow
  [0xff, 0xff, 0xff], // F white
];

/**
 * Default VGA 256-color palette (mode 13h).
 * Entries 0-15 (EGA) and 16-31 (grayscale) match real hardware; the
 * 216-color hue wheel (32-247) is a close visual approximation.
 */
function buildVgaPalette(): RGBTuple[] {
  const pal: RGBTuple[] = [];

  // 0-15: EGA colors (6-bit DAC channel = 2-bit value * 21)
  for (let i = 0; i < 16; i++) {
    pal.push([((i >> 2) & 3) * 21, ((i >> 1) & 3) * 21, (i & 3) * 21]);
  }

  // 16-31: grayscale ramp
  for (let i = 0; i < 16; i++) {
    const v = i * 4;
    pal.push([v, v, v]);
  }

  // 32-247: 216-color hue wheel (approximation of the VGA default)
  const levels = [0x2a, 0x55, 0x7f, 0xaa, 0xd4, 0xff];
  for (let i = 0; i < 216; i++) {
    const n = i % 72;
    let r = 0;
    let g = 0;
    let b = 0;
    if (n < 36) {
      const hue = Math.floor(n / 6);
      const v = levels[n % 6] ?? 0;
      if (hue === 0) {
        r = v;
      } else if (hue === 1) {
        r = v;
        g = Math.floor(v / 2);
      } else if (hue === 2) {
        g = v;
      } else if (hue === 3) {
        g = v;
        b = Math.floor(v / 2);
      } else if (hue === 4) {
        b = v;
      } else {
        b = v;
        r = Math.floor(v / 2);
      }
    } else {
      const n2 = n - 36;
      const hue = Math.floor(n2 / 6);
      const v = levels[n2 % 6] ?? 0;
      if (hue === 0) {
        r = v;
        b = Math.floor(v / 2);
      } else if (hue === 1) {
        r = v;
        g = Math.floor(v / 2);
        b = Math.floor(v / 2);
      } else if (hue === 2) {
        g = v;
        r = Math.floor(v / 2);
      } else if (hue === 3) {
        g = v;
        b = Math.floor(v / 2);
      } else if (hue === 4) {
        b = v;
        g = Math.floor(v / 2);
      } else {
        r = Math.floor(v / 2);
        g = Math.floor(v / 2);
        b = Math.floor(v / 2);
      }
    }
    pal.push([r, g, b]);
  }

  // 248-255: black
  for (let i = 0; i < 8; i++) {
    pal.push([0, 0, 0]);
  }

  return pal;
}

export const VGA_COLORS: RGBTuple[] = buildVgaPalette();

interface TextPage {
  chars: Uint8Array;
  attrs: Uint8Array;
  cursor: {
    row: number;
    col: number;
    visible: boolean;
    startLine: number;
    endLine: number;
  };
}

// ─── Screen ──────────────────────────────────────────────────────────────────

/**
 * BIOS-style video state: text pages with per-cell character + attribute,
 * hardware cursor, window scrolling, and a mode 13h graphics buffer.
 */
export class Screen {
  /** Current BIOS video mode (default 03h = 80x25 text) */
  public mode: number = 0x03;
  public cols: number = 80;
  public rows: number = 25;

  /** AX=1003h toggle: true = background blinking (renderers may ignore) */
  public blinkEnabled = false;

  private pages: TextPage[] = [];
  private activePageIndex = 0;
  private pixels = new Uint8Array(320 * 200);

  constructor() {
    this.setMode(0x03);
  }

  // ── Mode management ────────────────────────────────────────────────────────

  /** Supported modes: 0/1 = 40x25 text, 2/3 = 80x25 text, 13h = 320x200 gfx */
  public static isSupported(mode: number): boolean {
    return (mode >= 0 && mode <= 3) || mode === 0x13;
  }

  public get isTextMode(): boolean {
    return this.mode !== 0x13;
  }

  /** Switch video mode; clears the display to black */
  public setMode(mode: number): void {
    if (!Screen.isSupported(mode)) {
      throw new Error(`Unsupported video mode ${mode.toString(16)}h`);
    }
    this.mode = mode;
    this.blinkEnabled = false;

    if (mode === 0x13) {
      this.pixels.fill(0);
      return;
    }

    this.cols = mode <= 1 ? 40 : 80;
    this.rows = 25;
    this.activePageIndex = 0;
    this.pages = [];
    for (let p = 0; p < 8; p++) {
      this.pages.push({
        chars: new Uint8Array(this.cols * this.rows).fill(0x20),
        attrs: new Uint8Array(this.cols * this.rows).fill(0x07),
        cursor: { row: 0, col: 0, visible: true, startLine: 6, endLine: 7 },
      });
    }
  }

  /** Reset to the default BIOS state (mode 03h, black screen) */
  public reset(): void {
    this.setMode(0x03);
  }

  // ── Page selection ─────────────────────────────────────────────────────────

  public selectPage(page: number): void {
    if (page < 0 || page > 7) {
      throw new Error(`Invalid video page ${page}`);
    }
    this.activePageIndex = page;
  }

  private pageAt(page?: number): TextPage {
    const p = page ?? this.activePageIndex;
    const pg = this.pages[p];
    if (!pg) throw new Error(`Invalid video page ${p}`);
    return pg;
  }

  // ── Cursor ─────────────────────────────────────────────────────────────────

  public setCursorPos(row: number, col: number, page?: number): void {
    const pg = this.pageAt(page);
    pg.cursor.row = Math.max(0, Math.min(this.rows - 1, row));
    pg.cursor.col = Math.max(0, Math.min(this.cols - 1, col));
  }

  public getCursorPos(page?: number): { row: number; col: number } {
    const c = this.pageAt(page).cursor;
    return { row: c.row, col: c.col };
  }

  /** AH=01h: CH = start scanline (bit 5 set hides cursor), CL = end scanline */
  public setCursorShape(startLine: number, endLine: number): void {
    const c = this.pageAt().cursor;
    c.startLine = startLine & 0x1f;
    c.endLine = endLine & 0x1f;
    c.visible = (startLine & 0x20) === 0;
  }

  public getCursorShape(page?: number): {
    startLine: number;
    endLine: number;
    visible: boolean;
  } {
    const c = this.pageAt(page).cursor;
    return { startLine: c.startLine, endLine: c.endLine, visible: c.visible };
  }

  // ── Cell access ────────────────────────────────────────────────────────────

  public getCell(
    row: number,
    col: number,
    page?: number,
  ): { charCode: number; attribute: number } {
    const pg = this.pageAt(page);
    const idx = row * this.cols + col;
    return {
      charCode: pg.chars[idx] ?? 0x20,
      attribute: pg.attrs[idx] ?? 0x07,
    };
  }

  /**
   * AH=09h/0Ah: write a character `count` times starting at (row, col),
   * wrapping to the next line at the row end. Does not move the cursor.
   */
  public writeCharAt(
    row: number,
    col: number,
    charCode: number,
    attribute: number | null,
    count = 1,
    page?: number,
  ): void {
    const pg = this.pageAt(page);
    let r = Math.max(0, Math.min(this.rows - 1, row));
    let c = Math.max(0, Math.min(this.cols - 1, col));
    for (let i = 0; i < count; i++) {
      const idx = r * this.cols + c;
      pg.chars[idx] = charCode & 0xff;
      if (attribute !== null) {
        pg.attrs[idx] = attribute & 0xff;
      }
      c++;
      if (c >= this.cols) {
        c = 0;
        r++;
        if (r >= this.rows) break;
      }
    }
  }

  public readCharAt(
    row: number,
    col: number,
    page?: number,
  ): { charCode: number; attribute: number } {
    return this.getCell(row, col, page);
  }

  /** Clear the whole active page to blanks with the given attribute */
  public clear(attribute = 0x07): void {
    const pg = this.pageAt();
    pg.chars.fill(0x20);
    pg.attrs.fill(attribute);
    pg.cursor.row = 0;
    pg.cursor.col = 0;
  }

  // ── Scrolling (AH=06h / AH=07h) ────────────────────────────────────────────

  /**
   * Scroll a window up/down by `lines` (0 = clear the window), filling
   * exposed lines with blanks of the given attribute.
   */
  public scrollWindow(
    direction: "up" | "down",
    lines: number,
    attribute: number,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
  ): void {
    const left = Math.max(0, Math.min(x1, x2, this.cols - 1));
    const right = Math.max(0, Math.min(Math.max(x1, x2), this.cols - 1));
    const top = Math.max(0, Math.min(y1, y2, this.rows - 1));
    const bottom = Math.max(0, Math.min(Math.max(y1, y2), this.rows - 1));
    const width = right - left + 1;
    const height = bottom - top + 1;
    const amount = lines === 0 ? height : Math.min(lines, height);

    const pg = this.pageAt();

    for (let i = 0; i < height; i++) {
      let srcY: number;
      let dstY: number;
      if (direction === "up") {
        dstY = top + i;
        srcY = dstY + amount;
      } else {
        dstY = bottom - i;
        srcY = dstY - amount;
      }
      const dstIdx = dstY * this.cols + left;
      if (srcY >= top && srcY <= bottom) {
        pg.chars.copyWithin(
          dstIdx,
          srcY * this.cols + left,
          srcY * this.cols + left + width,
        );
        pg.attrs.copyWithin(
          dstIdx,
          srcY * this.cols + left,
          srcY * this.cols + left + width,
        );
      } else {
        pg.chars.fill(0x20, dstIdx, dstIdx + width);
        pg.attrs.fill(attribute & 0xff, dstIdx, dstIdx + width);
      }
    }
  }

  // ── Teletype (AH=0Eh) ──────────────────────────────────────────────────────

  /**
   * Write a character at the cursor with BIOS teletype semantics:
   * advances/wraps the cursor, handles CR/LF/BS/TAB/BELL, scrolls at bottom.
   */
  public teletype(charCode: number, attribute = 0x07): void {
    const pg = this.pageAt();
    const cur = pg.cursor;

    switch (charCode) {
      case 0x07: // bell — no-op
        return;
      case 0x08: // backspace
        if (cur.col > 0) {
          cur.col--;
        } else if (cur.row > 0) {
          cur.row--;
          cur.col = this.cols - 1;
        }
        return;
      case 0x09: // tab — advance to next 8-column stop
        cur.col = Math.min(this.cols - 1, (Math.floor(cur.col / 8) + 1) * 8);
        return;
      case 0x0a: // line feed
        this.advanceLine();
        return;
      case 0x0d: // carriage return
        cur.col = 0;
        return;
      default:
        if (charCode < 0x20) return; // other control characters ignored
        this.writeCharAt(cur.row, cur.col, charCode, attribute, 1);
        cur.col++;
        if (cur.col >= this.cols) {
          cur.col = 0;
          this.advanceLine();
        }
    }
  }

  private advanceLine(): void {
    const cur = this.pageAt().cursor;
    if (cur.row + 1 >= this.rows) {
      this.scrollWindow("up", 1, 0x07, 0, 0, this.cols - 1, this.rows - 1);
    } else {
      cur.row++;
    }
  }

  // ── Graphics (mode 13h) ────────────────────────────────────────────────────

  public setPixel(x: number, y: number, color: number): void {
    if (x < 0 || x >= 320 || y < 0 || y >= 200) return;
    this.pixels[y * 320 + x] = color & 0xff;
  }

  public getPixel(x: number, y: number): number {
    if (x < 0 || x >= 320 || y < 0 || y >= 200) return 0;
    return this.pixels[y * 320 + x] ?? 0;
  }

  public getPixelBuffer(): Uint8Array {
    return this.pixels;
  }

  // ── Debug/test helpers ─────────────────────────────────────────────────────

  /** Active page contents as text (one line per row, trailing spaces kept) */
  public getText(page?: number): string {
    const pg = this.pageAt(page);
    let out = "";
    for (let r = 0; r < this.rows; r++) {
      let line = "";
      for (let c = 0; c < this.cols; c++) {
        line += toGlyph(pg.chars[r * this.cols + c] ?? 0x20);
      }
      out += line + String.fromCharCode(10);
    }
    return out;
  }
}
