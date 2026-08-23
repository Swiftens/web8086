import { describe, it, expect } from "vitest";
import { CP437_TO_UNICODE, toGlyph } from "../cp437";
import { Screen } from "../Screen";

// ── CP437 mapping table ──────────────────────────────────────────────────────

describe("CP437_TO_UNICODE table", () => {
  it("has exactly 256 entries", () => {
    expect(CP437_TO_UNICODE).toHaveLength(256);
  });

  it("maps control characters (0x00–0x1F) to empty strings", () => {
    for (let i = 0x00; i <= 0x1f; i++) {
      expect(CP437_TO_UNICODE[i]).toBe("");
    }
  });

  it("maps NUL (0x00) to empty string — prints nothing", () => {
    expect(toGlyph(0x00)).toBe("");
  });

  it("maps space (0x20) to a space — prints a space", () => {
    expect(toGlyph(0x20)).toBe(" ");
  });

  it("maps DEL (0x7F) to empty string", () => {
    expect(toGlyph(0x7f)).toBe("");
  });

  it("maps standard ASCII (0x21–0x7E) correctly", () => {
    expect(toGlyph(0x21)).toBe("!");
    expect(toGlyph(0x41)).toBe("A");
    expect(toGlyph(0x61)).toBe("a");
    expect(toGlyph(0x7e)).toBe("~");
  });

  it("maps extended CP437 characters to Unicode", () => {
    // Box-drawing and block elements
    expect(toGlyph(0xb0)).toBe("░"); // light shade
    expect(toGlyph(0xb1)).toBe("▒"); // medium shade
    expect(toGlyph(0xb2)).toBe("▓"); // dark shade
    expect(toGlyph(0xb3)).toBe("│"); // box drawings light vertical
    expect(toGlyph(0xb4)).toBe("┤"); // box drawings light down and left
    expect(toGlyph(0xc4)).toBe("─"); // box drawings light horizontal
    expect(toGlyph(0xc5)).toBe("┼"); // box drawings light vertical and horizontal
    expect(toGlyph(0xc9)).toBe("╔"); // box drawings light down and right
    expect(toGlyph(0xcd)).toBe("═"); // box drawings double horizontal
    expect(toGlyph(0xce)).toBe("╬"); // box drawings double vertical and horizontal
    expect(toGlyph(0xdb)).toBe("█"); // full block
    expect(toGlyph(0xdc)).toBe("▄"); // lower half block
    expect(toGlyph(0xdd)).toBe("▌"); // left half block
    expect(toGlyph(0xde)).toBe("▐"); // right half block
    expect(toGlyph(0xdf)).toBe("▀"); // upper half block

    // Accented letters
    expect(toGlyph(0x80)).toBe("Ç");
    expect(toGlyph(0x81)).toBe("ü");
    expect(toGlyph(0x9b)).toBe("¢"); // cent sign
    expect(toGlyph(0x9c)).toBe("£"); // pound sign
    expect(toGlyph(0x9d)).toBe("¥"); // yen sign

    // Greek letters
    expect(toGlyph(0xe0)).toBe("α");
    expect(toGlyph(0xe2)).toBe("Γ");
    expect(toGlyph(0xe4)).toBe("Σ");
    expect(toGlyph(0xea)).toBe("Ω");

    // Math / symbols
    expect(toGlyph(0xf0)).toBe("≡"); // identical to
    expect(toGlyph(0xf1)).toBe("±"); // plus-minus
    expect(toGlyph(0xf2)).toBe("≥"); // greater-than or equal to
    expect(toGlyph(0xf3)).toBe("≤"); // less-than or equal to
    expect(toGlyph(0xf7)).toBe("≈"); // almost equal to
    expect(toGlyph(0xf8)).toBe("°"); // degree sign
    expect(toGlyph(0xfb)).toBe("√"); // square root
    expect(toGlyph(0xfd)).toBe("²"); // superscript two

    // 0xFF: non-breaking space
    expect(toGlyph(0xff)).toBe("\u00A0");
  });

  it("maps all 256 entries without undefined", () => {
    for (let i = 0; i < 256; i++) {
      expect(CP437_TO_UNICODE[i]).toBeDefined();
      expect(typeof CP437_TO_UNICODE[i]).toBe("string");
    }
  });
});

// ── toGlyph function ─────────────────────────────────────────────────────────

describe("toGlyph", () => {
  it("returns empty string for control characters", () => {
    expect(toGlyph(0x00)).toBe(""); // NUL
    expect(toGlyph(0x01)).toBe(""); // SOH
    expect(toGlyph(0x07)).toBe(""); // BEL
    expect(toGlyph(0x08)).toBe(""); // BS
    expect(toGlyph(0x09)).toBe(""); // TAB
    expect(toGlyph(0x0a)).toBe(""); // LF
    expect(toGlyph(0x0d)).toBe(""); // CR
    expect(toGlyph(0x1f)).toBe(""); // US
  });

  it("returns the character for printable ASCII", () => {
    expect(toGlyph(0x20)).toBe(" ");
    expect(toGlyph(0x41)).toBe("A");
    expect(toGlyph(0x61)).toBe("a");
    expect(toGlyph(0x7e)).toBe("~");
  });

  it("returns empty string for DEL (0x7F)", () => {
    expect(toGlyph(0x7f)).toBe("");
  });

  it("returns Unicode glyphs for extended CP437 codes", () => {
    expect(toGlyph(0xdb)).toBe("█");
    expect(toGlyph(0xb3)).toBe("│");
    expect(toGlyph(0xc4)).toBe("─");
    expect(toGlyph(0xc5)).toBe("┼");
    expect(toGlyph(0xc9)).toBe("╔");
    expect(toGlyph(0xcd)).toBe("═");
    expect(toGlyph(0xce)).toBe("╬");
    expect(toGlyph(0xfe)).toBe("■");
  });

  it("masks values above 0xFF", () => {
    expect(toGlyph(0x100)).toBe(toGlyph(0x00));
    expect(toGlyph(0x1ff)).toBe(toGlyph(0xff));
  });
});

// ── Integration: Screen.getText() with CP437 ─────────────────────────────────

describe("Screen.getText() with CP437", () => {
  it("renders ASCII text correctly", () => {
    const s = new Screen();
    for (const ch of "Hello") s.teletype(ch.charCodeAt(0));
    expect(s.getText()).toContain("Hello");
  });

  it("renders CP437 extended characters via writeCharAt", () => {
    const s = new Screen();
    // Write a box-drawing character (0xDB = █)
    s.writeCharAt(0, 0, 0xdb, 0x07, 1);
    expect(s.getText()).toContain("█");
  });

  it("renders multiple CP437 characters", () => {
    const s = new Screen();
    // Draw a simple box: ┌─┐
    //                    │ │
    //                    └─┘
    s.writeCharAt(0, 0, 0xda, 0x07, 1); // ┌
    s.writeCharAt(0, 1, 0xc4, 0x07, 1); // ─
    s.writeCharAt(0, 2, 0xbf, 0x07, 1); // ┐
    s.writeCharAt(1, 0, 0xb3, 0x07, 1); // │
    s.writeCharAt(1, 2, 0xb3, 0x07, 1); // │
    s.writeCharAt(2, 0, 0xc0, 0x07, 1); // └
    s.writeCharAt(2, 1, 0xc4, 0x07, 1); // ─
    s.writeCharAt(2, 2, 0xd9, 0x07, 1); // ┘
    const text = s.getText();
    expect(text).toContain("┌─┐");
    expect(text).toContain("│ │");
    expect(text).toContain("└─┘");
  });

  it("does not render NUL as a visible character in getText", () => {
    const s = new Screen();
    s.writeCharAt(0, 0, 0x00, 0x07, 1); // NUL
    s.writeCharAt(0, 1, 0x41, 0x07, 1); // 'A'
    const text = s.getText();
    // NUL maps to empty string, so 'A' should be at position 0 in the line
    expect(text).toContain("A");
    // The line should not contain a null character
    expect(text.charCodeAt(0)).not.toBe(0);
  });
});
