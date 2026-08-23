import { OperandEvaluator } from "./Instruction";

/**
 * Base address every segment resolves to in the flat memory model
 * (matches the CS/DS/SS/ES reset value, keeping memory consistent).
 */
export const FLAT_SEGMENT_BASE = 0x0700;

export interface ParsedInstruction {
  mnemonic: string;
  operands: string[];
  /** REP / REPE / REPZ / REPNE / REPNZ prefix, if present */
  prefix?: string;
  raw: string;
  sourceLine: number;
  ip: number;
}

/** One DB/DW data allocation resolved after code layout */
export interface DataEntry {
  /** Uppercase variable name, or null for anonymous allocations */
  name: string | null;
  /** DS-relative offset of this entry */
  offset: number;
  /** Initial byte contents */
  bytes: number[];
}

export interface AssembledProgram {
  instructions: ParsedInstruction[];
  labels: Map<string, number>;
  dataLabels: Map<string, number>;
  /** Variable name -> allocated size in bytes (DB=1 per value, DW=2 per value) */
  dataSizes: Map<string, number>;
  sourceMap: Map<number, number>; // source line to instruction index
  ipToIndex: Map<number, number>; // synthetic IP to instruction index
  dataEntries: DataEntry[];
  errors: string[];
  /** Instruction index where execution begins (`END label`), if specified */
  entryPoint: number | null;
  /** Stack size in bytes from `.STACK` (SP is initialized to this) */
  stackSize: number | null;
  /** Memory model from `.MODEL`, if specified */
  model: string | null;
  /** Segment name -> base address (flat model: all FLAT_SEGMENT_BASE) */
  segments: Map<string, number>;
  /** EQU constants, including built-ins @DATA and @CODE */
  equates: Map<string, number>;
  /** IP of the synthetic HLT stub appended for EXE-style entry points */
  terminationStubIp?: number;
}

interface ProcContext {
  name: string;
  isFar: boolean;
}

const VALID_MODELS = new Set([
  "TINY",
  "SMALL",
  "MEDIUM",
  "COMPACT",
  "LARGE",
  "HUGE",
  "FLAT",
]);

const PROCESSOR_DIRECTIVES = new Set([
  ".186",
  ".286",
  ".386",
  ".486",
  ".586",
  ".686",
  ".8086",
  ".8087",
]);

const META_DIRECTIVES = new Set(["ASSUME", "INCLUDE", "COMMENT"]);

export class Assembler {
  public static parse(source: string): AssembledProgram {
    // Normalize CRLF and split into lines (escape-free construction)
    const lines = source
      .split(String.fromCharCode(13) + String.fromCharCode(10))
      .flatMap((part) => part.split(String.fromCharCode(10)));
    const instructions: ParsedInstruction[] = [];
    const labels = new Map<string, number>();
    const dataLabels = new Map<string, number>();
    const dataSizes = new Map<string, number>();
    const sourceMap = new Map<number, number>();
    const ipToIndex = new Map<number, number>();
    const errors: string[] = [];
    const pendingData: { name: string | null; bytes: number[] }[] = [];
    const segments = new Map<string, number>();
    const equates = new Map<string, number>([
      ["@DATA", FLAT_SEGMENT_BASE],
      ["@CODE", FLAT_SEGMENT_BASE],
    ]);

    const procStack: ProcContext[] = [];
    const openSegments: string[] = [];

    let currentIp = 0x0100; // default COM origin
    let pendingLabel: string | null = null;
    let entryPoint: number | null = null;
    let stackSize: number | null = null;
    let model: string | null = null;

    for (let lineIdx = 0; lineIdx < lines.length; lineIdx++) {
      const rawLine = lines[lineIdx] ?? "";
      // Strip comments
      let cleanLine = rawLine;
      const commentIdx = cleanLine.indexOf(";");
      if (commentIdx !== -1) {
        cleanLine = cleanLine.substring(0, commentIdx);
      }
      cleanLine = cleanLine.trim();

      if (!cleanLine) continue;

      // Handle label at the beginning (e.g. "start:" or "loop1:").
      // The colon must directly terminate an identifier token, so that
      // segment syntax like "ASSUME CS:CODE" is not mistaken for a label.
      const labelMatch = /^([A-Za-z_@$][A-Za-z0-9_@$]*):/.exec(cleanLine);
      if (labelMatch) {
        const labelName = (labelMatch[1] ?? "").toUpperCase();
        labels.set(labelName, instructions.length);
        pendingLabel = labelName;
        cleanLine = cleanLine.substring(labelMatch[0].length).trim();
        if (!cleanLine) continue;
      }

      // Tokenize instruction
      const firstSpaceIdx = cleanLine.search(/\s/);
      const mnemonic =
        firstSpaceIdx === -1
          ? cleanLine.toUpperCase()
          : cleanLine.substring(0, firstSpaceIdx).trim().toUpperCase();
      const operandStr =
        firstSpaceIdx === -1 ? "" : cleanLine.substring(firstSpaceIdx).trim();

      // Directives handling
      if (mnemonic === "ORG") {
        currentIp = OperandEvaluator.parseImmediate(operandStr) || 0x0100;
        continue;
      }

      if (META_DIRECTIVES.has(mnemonic)) {
        continue; // Meta directives (ASSUME etc.)
      }

      // ── MASM-style structural directives ────────────────────────────────

      // name PROC [NEAR|FAR]  -> defines a callable label
      if (/^PROC\b/i.test(operandStr)) {
        if (procStack.length > 0) {
          errors.push(
            `Line ${lineIdx + 1}: Nested PROC '${mnemonic}' is not allowed (inside '${procStack[procStack.length - 1]?.name}')`,
          );
          continue;
        }
        labels.set(mnemonic, instructions.length);
        pendingLabel = null;
        procStack.push({ name: mnemonic, isFar: /\bFAR\b/i.test(operandStr) });
        continue;
      }

      // name ENDP
      if (/^ENDP\b/i.test(operandStr)) {
        const top = procStack[procStack.length - 1];
        if (!top) {
          errors.push(`Line ${lineIdx + 1}: ENDP without matching PROC`);
        } else {
          if (top.name !== mnemonic) {
            errors.push(
              `Line ${lineIdx + 1}: ENDP '${mnemonic}' does not match open PROC '${top.name}'`,
            );
          }
          procStack.pop();
        }
        continue;
      }

      // name SEGMENT [options]
      if (/^SEGMENT\b/i.test(operandStr)) {
        segments.set(mnemonic, FLAT_SEGMENT_BASE);
        openSegments.push(mnemonic);
        continue;
      }

      // name ENDS
      if (/^ENDS\b/i.test(operandStr)) {
        if (openSegments.length === 0) {
          errors.push(`Line ${lineIdx + 1}: ENDS without matching SEGMENT`);
        } else {
          openSegments.pop();
        }
        continue;
      }

      // name EQU expression
      const equMatch = /^EQU\s+(\S+)\s*$/i.exec(operandStr);
      if (equMatch) {
        equates.set(
          mnemonic,
          OperandEvaluator.parseImmediate(equMatch[1] ?? "") & 0xffff,
        );
        continue;
      }

      // .MODEL model
      if (mnemonic === ".MODEL" || mnemonic === "MODEL") {
        const m = operandStr.trim().toUpperCase();
        if (!VALID_MODELS.has(m)) {
          errors.push(
            `Line ${lineIdx + 1}: Unknown memory model '${operandStr}' (use TINY, SMALL, MEDIUM, COMPACT, LARGE, HUGE or FLAT)`,
          );
        } else {
          model = m;
        }
        continue;
      }

      // .STACK [size]
      if (mnemonic === ".STACK") {
        stackSize = operandStr
          ? OperandEvaluator.parseImmediate(operandStr)
          : 0x400; // MASM default: 1 KB
        continue;
      }

      // .DATA / .CODE section markers (data is collected into the data area
      // regardless of source position, so these need no further action)
      if (mnemonic === ".DATA" || mnemonic === ".CODE") {
        continue;
      }

      // Processor directives and emu8086 pragmas — tolerated and ignored
      if (PROCESSOR_DIRECTIVES.has(mnemonic) || mnemonic.startsWith("#")) {
        continue;
      }

      // END [startLabel] — stops parsing, records the entry point
      if (mnemonic === "END") {
        const target = operandStr.trim().toUpperCase();
        if (target) {
          const idx = labels.get(target);
          if (idx === undefined) {
            errors.push(
              `Line ${lineIdx + 1}: END label '${target}' is not defined`,
            );
          } else {
            entryPoint = idx;
          }
        }
        break; // everything after END is ignored (emu8086 behavior)
      }

      // ── REP-family prefixes: attach to the following string operation ──
      if (/^REP(E|Z|NE|NZ)?$/.test(mnemonic)) {
        if (!operandStr) {
          errors.push(
            `Line ${lineIdx + 1}: ${mnemonic} requires an instruction to repeat`,
          );
          continue;
        }
        const innerSpace = operandStr.search(/\s/);
        const innerMnemonic =
          innerSpace === -1
            ? operandStr.toUpperCase()
            : operandStr.substring(0, innerSpace).trim().toUpperCase();
        const innerOperandStr =
          innerSpace === -1 ? "" : operandStr.substring(innerSpace).trim();

        const parsed: ParsedInstruction = {
          mnemonic: innerMnemonic,
          operands: Assembler.splitOperands(innerOperandStr),
          prefix: mnemonic,
          raw: rawLine.trim(),
          sourceLine: lineIdx + 1,
          ip: currentIp,
        };
        sourceMap.set(lineIdx + 1, instructions.length);
        ipToIndex.set(currentIp, instructions.length);
        instructions.push(parsed);
        currentIp += 2;
        pendingLabel = null;
        continue;
      }

      // ── DB / DW data directives ──────────────────────────────────────────
      // Anonymous:  "DB 1, 2, 'AB'"   Named:  "myVar DW 5"
      let dataIsWord: boolean | null = null;
      let dataName: string | null = null;
      let dataRest = "";

      if (mnemonic === "DB" || mnemonic === "DW") {
        dataIsWord = mnemonic === "DW";
        dataRest = operandStr;
      } else if (/^(DB|DW)(\s|$)/i.test(operandStr)) {
        dataIsWord = /^DW/i.test(operandStr.trim());
        dataName = mnemonic;
        dataRest = operandStr.replace(/^(DB|DW)\s*/i, "");
      }

      if (dataIsWord !== null) {
        if (!dataRest.trim()) {
          errors.push(
            `Line ${lineIdx + 1}: ${dataIsWord ? "DW" : "DB"} requires at least one value`,
          );
          continue;
        }
        // Rebind a standalone "name:" label to this data entry instead of code
        if (
          dataName === null &&
          pendingLabel !== null &&
          labels.get(pendingLabel) === instructions.length
        ) {
          dataName = pendingLabel;
          labels.delete(pendingLabel);
        }
        try {
          const bytes = Assembler.parseDataValues(dataRest, dataIsWord);
          pendingData.push({ name: dataName, bytes });
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : String(err);
          errors.push(`Line ${lineIdx + 1}: Invalid data value (${msg})`);
        }
        pendingLabel = null;
        continue;
      }

      // ── Regular instruction ──────────────────────────────────────────────
      // RET inside a FAR procedure behaves as RETF (MASM semantics)
      const emitMnemonic =
        mnemonic === "RET" && procStack[procStack.length - 1]?.isFar
          ? "RETF"
          : mnemonic;

      const parsed: ParsedInstruction = {
        mnemonic: emitMnemonic,
        operands: Assembler.splitOperands(operandStr),
        raw: rawLine.trim(),
        sourceLine: lineIdx + 1,
        ip: currentIp,
      };

      sourceMap.set(lineIdx + 1, instructions.length);
      ipToIndex.set(currentIp, instructions.length);
      instructions.push(parsed);
      currentIp += 2; // rough estimated byte size per instruction
      pendingLabel = null;
    }

    // Assign data offsets immediately after the last instruction
    let dataOffset = currentIp & 0xffff;
    const dataEntries: DataEntry[] = [];
    for (const entry of pendingData) {
      dataEntries.push({
        name: entry.name,
        offset: dataOffset,
        bytes: entry.bytes,
      });
      if (entry.name !== null) {
        dataLabels.set(entry.name, dataOffset);
        dataSizes.set(entry.name, entry.bytes.length);
      }
      dataOffset += entry.bytes.length;
    }

    return {
      instructions,
      labels,
      dataLabels,
      dataSizes,
      sourceMap,
      ipToIndex,
      dataEntries,
      errors,
      entryPoint,
      stackSize,
      model,
      segments,
      equates,
    };
  }

  /**
   * Parse comma-separated operands/values, respecting brackets and quotes.
   */
  public static splitOperands(operandStr: string): string[] {
    const operands: string[] = [];
    if (!operandStr) return operands;

    let currentOp = "";
    let insideBracket = false;
    let insideQuote = false;
    let quoteChar = "";

    for (let i = 0; i < operandStr.length; i++) {
      const ch = operandStr[i];
      if ((ch === "'" || ch === '"') && !insideBracket) {
        if (!insideQuote) {
          insideQuote = true;
          quoteChar = ch;
        } else if (quoteChar === ch) {
          insideQuote = false;
        }
        currentOp += ch;
      } else if (ch === "[" && !insideQuote) {
        insideBracket = true;
        currentOp += ch;
      } else if (ch === "]" && !insideQuote) {
        insideBracket = false;
        currentOp += ch;
      } else if (ch === "," && !insideBracket && !insideQuote) {
        operands.push(currentOp.trim());
        currentOp = "";
      } else {
        currentOp += ch;
      }
    }
    if (currentOp.trim()) {
      operands.push(currentOp.trim());
    }
    return operands;
  }

  /**
   * Parse DB/DW initializer values: numbers, '?' (uninitialized),
   * character strings ('AB'), and n DUP (...) repetition.
   */
  public static parseDataValues(rest: string, isWord: boolean): number[] {
    const mask = isWord ? 0xffff : 0xff;
    const out: number[] = [];

    for (const item of Assembler.splitOperands(rest)) {
      const t = item.trim();

      // n DUP (values)
      const dupMatch = /^(\d+)\s*DUP\s*\(([\s\S]*)\)$/i.exec(t);
      if (dupMatch) {
        const count = parseInt(dupMatch[1] ?? "0", 10);
        const inner = Assembler.parseDataValues(dupMatch[2] ?? "", isWord);
        for (let i = 0; i < count; i++) {
          out.push(...inner);
        }
        continue;
      }

      // Uninitialized
      if (t === "?" || t === "") {
        out.push(0);
        continue;
      }

      // Character string
      if (
        (t.startsWith("'") && t.endsWith("'") && t.length >= 3) ||
        (t.startsWith('"') && t.endsWith('"') && t.length >= 3)
      ) {
        const str = t.slice(1, -1);
        for (const ch of str) {
          out.push(ch.charCodeAt(0) & 0xff);
        }
        continue;
      }

      // Numeric literal
      const num = OperandEvaluator.parseImmediate(t);
      if (Number.isNaN(num) || (num === 0 && !/^0(\s*$|[hbdHBD])/i.test(t))) {
        throw new Error(`cannot parse '${t}'`);
      }
      if (isWord) {
        // Words occupy two bytes (little-endian)
        out.push(num & 0xff, (num >> 8) & 0xff);
      } else {
        out.push(num & mask);
      }
    }

    return out;
  }
}
