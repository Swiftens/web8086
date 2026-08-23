import React from "react";

// ─── Token Definition Lists ──────────────────────────────────────────────────

const SEGMENT_REGISTERS = new Set(["CS", "DS", "SS", "ES"]);

const GENERAL_REGISTERS = new Set([
  "AX",
  "AH",
  "AL",
  "BX",
  "BH",
  "BL",
  "CX",
  "CH",
  "CL",
  "DX",
  "DH",
  "DL",
  "SP",
  "BP",
  "SI",
  "DI",
  "IP",
]);

const INSTRUCTIONS_AND_DIRECTIVES = new Set([
  // Instructions
  "MOV",
  "ADD",
  "SUB",
  "INC",
  "DEC",
  "CMP",
  "MUL",
  "IMUL",
  "DIV",
  "IDIV",
  "AND",
  "OR",
  "XOR",
  "NOT",
  "NEG",
  "TEST",
  "SHL",
  "SHR",
  "SAR",
  "ROL",
  "ROR",
  "JMP",
  "JE",
  "JNE",
  "JZ",
  "JNZ",
  "JG",
  "JGE",
  "JL",
  "JLE",
  "JA",
  "JAE",
  "JB",
  "JBE",
  "JC",
  "JNC",
  "JO",
  "JNO",
  "JS",
  "JNS",
  "JP",
  "JNP",
  "LOOP",
  "LOOPE",
  "LOOPNE",
  "LOOPZ",
  "LOOPNZ",
  "CALL",
  "RET",
  "RETN",
  "RETF",
  "PUSH",
  "POP",
  "PUSHF",
  "POPF",
  "XCHG",
  "INT",
  "IRET",
  "IN",
  "OUT",
  "LEA",
  "LDS",
  "LES",
  "HLT",
  "NOP",
  "CLC",
  "STC",
  "CLI",
  "STI",
  "CLD",
  "STD",
  "CBW",
  "CWD",
  // Directives, Segments & Procs
  "PROC",
  "ENDP",
  "ORG",
  "SEGMENT",
  "ENDS",
  "ASSUME",
  "MACRO",
  "ENDM",
  "DATA",
  "CODE",
  "STACK",
  "DB",
  "DW",
  "DD",
  "DQ",
  "DT",
  "EQU",
  "OFFSET",
  "PTR",
  "BYTE",
  "WORD",
  "DWORD",
  "NEAR",
  "FAR",
  "START",
  "END",
  "MODEL",
  "SMALL",
  "TINY",
  "MEDIUM",
  "COMPACT",
  "LARGE",
  "HUGE",
  "FLAT",
  // Built-in assembly-time constants
  "@DATA",
  "@CODE",
]);

// ─── Colors ──────────────────────────────────────────────────────────────────
export const SYNTAX_COLORS = {
  string: "#9333ea", // Purple
  instruction: "#2563eb", // Blue
  register: "#dc2626", // Red
  comment: "#16a34a", // Green
  segment: "#800000", // Maroon
  bracket: "#2563eb", // Blue for memory reference brackets
  memAddress: "#dc2626", // Red for memory reference inner expression
  default: "inherit",
};

/**
 * Tokenize a single line of 8086 Assembly into highlighted React nodes
 */
export function highlightLine(line: string, lineKey: number): React.ReactNode {
  if (!line) {
    return <span key={lineKey}></span>;
  }

  const nodes: React.ReactNode[] = [];
  let i = 0;
  const len = line.length;

  while (i < len) {
    const ch = line[i];

    // 1. Comment (; to end of line) -> Green
    if (ch === ";") {
      const commentText = line.substring(i);
      nodes.push(
        <span key={`${lineKey}-${i}`} style={{ color: SYNTAX_COLORS.comment }}>
          {commentText}
        </span>,
      );
      break;
    }

    // 2. String literal ('...' or "...") -> Purple
    if (ch === "'" || ch === '"') {
      const quote = ch;
      let j = i + 1;
      while (j < len && line[j] !== quote) {
        j++;
      }
      if (j < len && line[j] === quote) {
        j++; // include closing quote
      }
      const strText = line.substring(i, j);
      nodes.push(
        <span key={`${lineKey}-${i}`} style={{ color: SYNTAX_COLORS.string }}>
          {strText}
        </span>,
      );
      i = j;
      continue;
    }

    // 3. Memory Reference [ ... ] -> Brackets Blue, Address Red
    if (ch === "[") {
      let j = i + 1;
      while (j < len && line[j] !== "]" && line[j] !== ";") {
        j++;
      }

      if (j < len && line[j] === "]") {
        // We have a full [ ... ] memory reference
        const inner = line.substring(i + 1, j);
        nodes.push(
          <span
            key={`${lineKey}-lb-${i}`}
            style={{ color: SYNTAX_COLORS.bracket, fontWeight: "bold" }}
          >
            [
          </span>,
        );
        nodes.push(
          <span
            key={`${lineKey}-addr-${i}`}
            style={{ color: SYNTAX_COLORS.memAddress }}
          >
            {inner}
          </span>,
        );
        nodes.push(
          <span
            key={`${lineKey}-rb-${i}`}
            style={{ color: SYNTAX_COLORS.bracket, fontWeight: "bold" }}
          >
            ]
          </span>,
        );
        i = j + 1;
        continue;
      } else {
        // Stray '[' without closing bracket
        nodes.push(
          <span
            key={`${lineKey}-${i}`}
            style={{ color: SYNTAX_COLORS.bracket }}
          >
            [
          </span>,
        );
        i++;
        continue;
      }
    }

    // 4. Identifier / Word / Number / Keyword
    if (/[a-zA-Z0-9_@]/.test(ch ?? "")) {
      let j = i;
      while (j < len && /[a-zA-Z0-9_@]/.test(line[j] ?? "")) {
        j++;
      }
      const word = line.substring(i, j);
      const upper = word.toUpperCase();

      if (SEGMENT_REGISTERS.has(upper)) {
        // Segment registers -> Maroon
        nodes.push(
          <span
            key={`${lineKey}-${i}`}
            style={{ color: SYNTAX_COLORS.segment, fontWeight: "600" }}
          >
            {word}
          </span>,
        );
      } else if (GENERAL_REGISTERS.has(upper)) {
        // General / Pointer / Index Registers -> Red
        nodes.push(
          <span
            key={`${lineKey}-${i}`}
            style={{ color: SYNTAX_COLORS.register, fontWeight: "600" }}
          >
            {word}
          </span>,
        );
      } else if (INSTRUCTIONS_AND_DIRECTIVES.has(upper)) {
        // Instructions, Procs, Directives -> Blue
        nodes.push(
          <span
            key={`${lineKey}-${i}`}
            style={{ color: SYNTAX_COLORS.instruction, fontWeight: "600" }}
          >
            {word}
          </span>,
        );
      } else {
        // Labels / Constants / Hex numbers
        nodes.push(<span key={`${lineKey}-${i}`}>{word}</span>);
      }
      i = j;
      continue;
    }

    // 5. Default single characters (spaces, commas, colons, arithmetic)
    nodes.push(<span key={`${lineKey}-${i}`}>{ch}</span>);
    i++;
  }

  return <span key={lineKey}>{nodes}</span>;
}

/**
 * Highlight full multi-line code string
 */
export function highlightCode(code: string): React.ReactNode {
  const lines = code.split("\n");
  return lines.map((line, idx) => (
    <React.Fragment key={idx}>
      {highlightLine(line, idx)}
      {idx < lines.length - 1 ? "\n" : ""}
    </React.Fragment>
  ));
}
