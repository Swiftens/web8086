// ─── Scan codes ──────────────────────────────────────────────────────────────

/** BIOS scan codes for keys we can translate from browser keydown events */
export const SCAN_CODES: Record<string, number> = {
  Escape: 0x01,
  "1": 0x02,
  "2": 0x03,
  "3": 0x04,
  "4": 0x05,
  "5": 0x06,
  "6": 0x07,
  "7": 0x08,
  "8": 0x09,
  "9": 0x0a,
  "0": 0x0b,
  "-": 0x0c,
  "=": 0x0d,
  Backspace: 0x0e,
  Tab: 0x0f,
  q: 0x10,
  w: 0x11,
  e: 0x12,
  r: 0x13,
  t: 0x14,
  y: 0x15,
  u: 0x16,
  i: 0x17,
  o: 0x18,
  p: 0x19,
  "[": 0x1a,
  "]": 0x1b,
  Enter: 0x1c,
  a: 0x1e,
  s: 0x1f,
  d: 0x20,
  f: 0x21,
  g: 0x22,
  h: 0x23,
  j: 0x24,
  k: 0x25,
  l: 0x26,
  ";": 0x27,
  "'": 0x28,
  "`": 0x29,
  [String.fromCharCode(92)]: 0x2b, // backslash key
  z: 0x2c,
  x: 0x2d,
  c: 0x2e,
  v: 0x2f,
  b: 0x30,
  n: 0x31,
  m: 0x32,
  ",": 0x33,
  ".": 0x34,
  "/": 0x35,
  " ": 0x39,
};

/** Map shifted symbol characters back to their unshifted base key */
const SHIFTED_TO_BASE: Record<string, string> = {
  "!": "1",
  "@": "2",
  "#": "3",
  $: "4",
  "%": "5",
  "^": "6",
  "&": "7",
  "*": "8",
  "(": "9",
  ")": "0",
  _: "-",
  "+": "=",
  "{": "[",
  "}": "]",
  "|": String.fromCharCode(92), // backslash
  ":": ";",
  '"': "'",
  "<": ",",
  ">": ".",
  "?": "/",
  "~": "`",
};

export interface Keystroke {
  scanCode: number;
  ascii: number;
}

// ─── Keyboard ────────────────────────────────────────────────────────────────

/**
 * BIOS-style keyboard buffer (FIFO of keystrokes) with translation from
 * browser KeyboardEvent keys to ASCII + scan code pairs.
 */
export class Keyboard {
  private buffer: Keystroke[] = [];
  private static readonly CAPACITY = 16;

  /** Translate a browser event key to a keystroke, or null if unmapped */
  public static translate(key: string): Keystroke | null {
    if (key.length === 1) {
      const lower = key.toLowerCase();
      const scan = SCAN_CODES[lower] ?? SCAN_CODES[SHIFTED_TO_BASE[key] ?? ""];
      if (scan === undefined) return null;
      return { scanCode: scan, ascii: key.charCodeAt(0) & 0xff };
    }
    // Named keys
    switch (key) {
      case "Enter":
        return { scanCode: 0x1c, ascii: 0x0d };
      case "Backspace":
        return { scanCode: 0x0e, ascii: 0x08 };
      case "Tab":
        return { scanCode: 0x0f, ascii: 0x09 };
      case "Escape":
        return { scanCode: 0x01, ascii: 0x1b };
      default:
        return null;
    }
  }

  /** Push a keystroke into the buffer (oldest dropped when full) */
  public push(scanCode: number, ascii: number): void {
    if (this.buffer.length >= Keyboard.CAPACITY) {
      this.buffer.shift();
    }
    this.buffer.push({ scanCode: scanCode & 0xff, ascii: ascii & 0xff });
  }

  public pushEvent(key: string): boolean {
    const stroke = Keyboard.translate(key);
    if (!stroke) return false;
    this.push(stroke.scanCode, stroke.ascii);
    return true;
  }

  public hasKey(): boolean {
    return this.buffer.length > 0;
  }

  /** Remove and return the oldest keystroke */
  public read(): Keystroke | undefined {
    return this.buffer.shift();
  }

  /** Return the oldest keystroke without removing it */
  public peek(): Keystroke | undefined {
    return this.buffer[0];
  }

  /** AH=0Ch flush: discard all buffered keystrokes */
  public flush(): void {
    this.buffer = [];
  }
}
