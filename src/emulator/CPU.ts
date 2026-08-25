import { Flags } from "./Flags";
import { Memory } from "./Memory";
import { Registers } from "./Registers";
import { InstructionSet } from "./InstructionSet";
import {
  Assembler,
  type AssembledProgram,
  type ParsedInstruction,
} from "./Assembler";
import { OperandEvaluator } from "./Instruction";
import { push16, pop16 } from "./instructions/shared";
import { Screen } from "./Screen";
import { Keyboard } from "./Keyboard";
import { Mouse } from "./Mouse";
import { DosFileSystem, DosError } from "./DosFileSystem";

/** Thrown by input services when they must suspend until a key arrives */
class WaitForKeysSignal extends Error {}

const FLOPPY_BYTES = 80 * 2 * 18 * 512; // 1.44 MB per virtual drive

export type CPUStatus = "idle" | "ready" | "running" | "halted" | "error";

export type CPUListener = (cpu: CPU) => void;

export class CPU {
  public readonly registers: Registers;
  public readonly flags: Flags;
  public readonly memory: Memory;
  public readonly instructionSet: InstructionSet;
  /** BIOS-style video state (mode 03h = 80x25 text by default) */
  public readonly screen: Screen = new Screen();
  /** BIOS keyboard buffer */
  public readonly keyboard: Keyboard = new Keyboard();
  /** Virtual mouse driver (INT 33h) */
  public readonly mouse: Mouse = new Mouse();
  /** In-memory virtual DOS file system (INT 21h file services) */
  public readonly dosFs: DosFileSystem = new DosFileSystem();
  /** Virtual floppy disks A:-D: (INT 13h), 1.44 MB each */
  private readonly floppies: Uint8Array[] = [
    new Uint8Array(FLOPPY_BYTES),
    new Uint8Array(FLOPPY_BYTES),
    new Uint8Array(FLOPPY_BYTES),
    new Uint8Array(FLOPPY_BYTES),
  ];

  private _status: CPUStatus = "idle";
  private _program: AssembledProgram | null = null;
  private _currentInstrIndex: number = 0;
  private _messages: string[] = [];
  private _listeners: Set<CPUListener> = new Set();
  private _runTimer: number | null = null;
  private _cycleCount: number = 0;
  /** Delay (ms) between run-loop steps; 0 = run as fast as possible */
  private _stepDelay: number = 0;
  private _modifiedRegisters: Set<string> = new Set();
  private _ports: Map<number, number> = new Map();
  /** Suspended because an input function is waiting for a keystroke */
  private _awaitingKey = false;
  /** Timestamp (ms) until which INT 15h/86h asked execution to pause */
  private _waitUntil: number | null = null;
  /** State of an in-progress INT 21h AH=0Ah buffered line input */
  private _lineInput: {
    bufferAddr: number;
    maxSize: number;
    chars: number[];
  } | null = null;

  constructor() {
    this.registers = new Registers();
    this.flags = new Flags();
    this.memory = new Memory();
    this.instructionSet = new InstructionSet();
  }

  // ─── Subscriptions & React Reactivity ────────────────────────────────────────

  public subscribe(listener: CPUListener): () => void {
    this._listeners.add(listener);
    return () => {
      this._listeners.delete(listener);
    };
  }

  public notify(): void {
    for (const listener of this._listeners) {
      listener(this);
    }
  }

  // ─── Getters ─────────────────────────────────────────────────────────────────

  public get status(): CPUStatus {
    return this._status;
  }
  public get program(): AssembledProgram | null {
    return this._program;
  }
  public get currentInstructionIndex(): number {
    return this._currentInstrIndex;
  }
  public get messages(): string[] {
    return [...this._messages];
  }
  public get cycleCount(): number {
    return this._cycleCount;
  }
  public get stepDelay(): number {
    return this._stepDelay;
  }
  public get modifiedRegisters(): Set<string> {
    return this._modifiedRegisters;
  }

  /** True while a program is suspended waiting for a keystroke */
  public get isWaitingForKey(): boolean {
    return this._awaitingKey;
  }

  /** Feed a browser event key into the keyboard buffer (and resume waits) */
  public pushKeyEvent(key: string): boolean {
    const pushed = this.keyboard.pushEvent(key);
    if (pushed) this.resumeFromKey();
    return pushed;
  }

  /** Inject a raw keystroke (scan code + ASCII) and resume waits */
  public injectKey(scanCode: number, ascii: number): void {
    this.keyboard.push(scanCode, ascii);
    this.resumeFromKey();
  }

  /** Called after a keystroke arrives: clears the wait and resumes running */
  public resumeFromKey(): void {
    if (!this._awaitingKey) return;
    this._awaitingKey = false;
    if (this._status === "running") {
      this.scheduleNextStep(0);
    }
    this.notify();
  }

  /**
   * Set the delay (ms) between run-loop steps. When running, the pending
   * timer is rescheduled so the new delay takes effect immediately.
   */
  public setStepDelay(delayMs: number): void {
    this._stepDelay = Math.max(0, delayMs);
    if (this._status === "running" && !this._awaitingKey) {
      this.scheduleNextStep(this._stepDelay);
    }
  }

  /** Update the virtual mouse position over the screen */
  public setMousePosition(x: number, y: number): void {
    this.mouse.setPosition(x, y);
  }

  /** Update virtual mouse buttons */
  public setMouseButtons(leftDown: boolean, rightDown: boolean): void {
    this.mouse.setButtons(leftDown, rightDown);
  }

  public isRegisterModified(name: string): boolean {
    return this._modifiedRegisters.has(name.toUpperCase().trim());
  }

  public isMemoryModified(addr: number): boolean {
    return this.memory.isModified(addr);
  }

  /** DS-relative offset of a DB/DW data variable, if defined */
  public getDataLabelOffset(name: string): number | undefined {
    if (!this._program) return undefined;
    return this._program.dataLabels.get(name.toUpperCase().trim());
  }

  /** Allocated byte size of a DB/DW data variable, if defined */
  public getDataLabelSize(name: string): number | undefined {
    if (!this._program) return undefined;
    return this._program.dataSizes.get(name.toUpperCase().trim());
  }

  /**
   * Resolve a named constant: EQU definitions, segment names, or built-ins
   * like @DATA/@CODE. Returns undefined when the name is not a constant.
   */
  public getConstant(name: string): number | undefined {
    const key = name.toUpperCase().trim();
    return this._program?.equates.get(key) ?? this._program?.segments.get(key);
  }

  /**
   * Resolve the address (offset) of a name: data variables use their
   * DS-relative offset; code labels/procs use their synthetic IP.
   */
  public getOffsetOf(name: string): number | undefined {
    const key = name.toUpperCase().trim();
    const dataOff = this.getDataLabelOffset(key);
    if (dataOff !== undefined) return dataOff;
    const idx = this._program?.labels.get(key);
    if (idx !== undefined && this._program) {
      for (const [ip, index] of this._program.ipToIndex) {
        if (index === idx) return ip;
      }
    }
    return undefined;
  }

  /** Virtual I/O port read (ports default to 0) */
  public readPort(port: number, is16Bit: boolean): number {
    const stored = this._ports.get(port & 0xffff) ?? 0;
    return is16Bit ? stored & 0xffff : stored & 0xff;
  }

  /** Virtual I/O port write */
  public writePort(port: number, value: number, is16Bit: boolean): void {
    this._ports.set(port & 0xffff, value & (is16Bit ? 0xffff : 0xff));
  }

  public get currentInstruction(): ParsedInstruction | null {
    if (
      !this._program ||
      this._currentInstrIndex >= this._program.instructions.length
    ) {
      return null;
    }
    return this._program.instructions[this._currentInstrIndex] ?? null;
  }

  // ─── Compilation & Execution ─────────────────────────────────────────────────

  public compile(source: string): boolean {
    this.stop();
    this._messages = [];
    this._cycleCount = 0;

    try {
      this._program = Assembler.parse(source);
      if (this._program.errors.length > 0) {
        this._status = "error";
        this._messages = [...this._program.errors];
        this.notify();
        return false;
      }

      // Semantic validation against the registered instruction set
      for (const instr of this._program.instructions) {
        const handler = this.instructionSet.get(instr.mnemonic);
        if (!handler) {
          this._program.errors.push(
            `Line ${instr.sourceLine}: Unsupported instruction '${instr.mnemonic}'`,
          );
          continue;
        }
        if (
          handler.minOperands !== undefined &&
          instr.operands.length < handler.minOperands
        ) {
          this._program.errors.push(
            `Line ${instr.sourceLine}: ${instr.mnemonic} requires at least ${handler.minOperands} operand(s)`,
          );
        }
        if (
          handler.maxOperands !== undefined &&
          instr.operands.length > handler.maxOperands
        ) {
          this._program.errors.push(
            `Line ${instr.sourceLine}: ${instr.mnemonic} allows at most ${handler.maxOperands} operand(s)`,
          );
        }
      }
      if (this._program.errors.length > 0) {
        this._status = "error";
        this._messages = [...this._program.errors];
        this.notify();
        return false;
      }

      // EXE-style entry point (`END label`): append a synthetic HLT stub and
      // pre-push its address so a trailing RET in the entry procedure
      // terminates cleanly (mirrors how DOS returns to the PSP)
      if (this._program.entryPoint !== null) {
        const last =
          this._program.instructions[this._program.instructions.length - 1];
        const stubIp = ((last?.ip ?? 0x0100) + 2) & 0xffff;
        this._program.instructions.push({
          mnemonic: "HLT",
          operands: [],
          raw: "; termination stub",
          sourceLine: 0,
          ip: stubIp,
        });
        this._program.ipToIndex.set(
          stubIp,
          this._program.instructions.length - 1,
        );
        this._program.terminationStubIp = stubIp;
      }

      this.reset();
      this._status = "ready";
      this._messages.push(
        `Compilation successful. ${this._program.instructions.length} instructions loaded.`,
      );
      this.notify();
      return true;
    } catch (err: unknown) {
      this._status = "error";
      const message = err instanceof Error ? err.message : String(err);
      this._messages.push(`Compilation error: ${message}`);
      this.notify();
      return false;
    }
  }

  public step(): boolean {
    if (!this._program || this._program.instructions.length === 0) {
      this._messages.push("No compiled program to run. Click Compile first.");
      this.notify();
      return false;
    }

    if (this._status === "halted") {
      this._messages.push("Program is halted. Reset to run again.");
      this.notify();
      return false;
    }

    if (this._currentInstrIndex >= this._program.instructions.length) {
      this.halt();
      return false;
    }

    const instr = this._program.instructions[this._currentInstrIndex];
    if (!instr) {
      this.halt();
      return false;
    }

    const handler = this.instructionSet.get(instr.mnemonic);
    if (!handler) {
      this._status = "error";
      this._messages.push(
        `Line ${instr.sourceLine}: Unsupported instruction '${instr.mnemonic}'`,
      );
      this.notify();
      return false;
    }

    // Snapshot registers before executing instruction
    const prev = {
      ax: this.registers.ax,
      ah: this.registers.ah,
      al: this.registers.al,
      bx: this.registers.bx,
      bh: this.registers.bh,
      bl: this.registers.bl,
      cx: this.registers.cx,
      ch: this.registers.ch,
      cl: this.registers.cl,
      dx: this.registers.dx,
      dh: this.registers.dh,
      dl: this.registers.dl,
      sp: this.registers.sp,
      bp: this.registers.bp,
      si: this.registers.si,
      di: this.registers.di,
      cs: this.registers.cs,
      ds: this.registers.ds,
      ss: this.registers.ss,
      es: this.registers.es,
    };

    // Clear previous memory and register modification highlights
    this.memory.clearModified();
    this._modifiedRegisters.clear();
    const savedIndex = this._currentInstrIndex;

    try {
      // Update IP to point to current instruction
      this.registers.ip = instr.ip;

      if (instr.prefix) {
        // REP-family prefix: repeat the string operation while CX != 0
        // (REPE/REPZ also require ZF=1 to continue; REPNE/REPNZ require ZF=0)
        const isConditional =
          instr.prefix === "REPE" ||
          instr.prefix === "REPZ" ||
          instr.prefix === "REPNE" ||
          instr.prefix === "REPNZ";
        const wantZF = instr.prefix === "REPE" || instr.prefix === "REPZ";

        while (this.registers.cx !== 0) {
          this._cycleCount++;
          handler.execute({
            cpu: this,
            mnemonic: instr.mnemonic,
            operands: instr.operands,
            raw: instr.raw,
            sourceLine: instr.sourceLine,
          });
          this.registers.cx = (this.registers.cx - 1) & 0xffff;
          if (isConditional) {
            const match = wantZF ? this.flags.ZF : !this.flags.ZF;
            if (!match) break;
          }
        }
        this._currentInstrIndex++;
      } else {
        this._currentInstrIndex++;
        this._cycleCount++;

        handler.execute({
          cpu: this,
          mnemonic: instr.mnemonic,
          operands: instr.operands,
          raw: instr.raw,
          sourceLine: instr.sourceLine,
        });
      }

      // Compare registers and record changes
      if (this.registers.ax !== prev.ax) this._modifiedRegisters.add("AX");
      if (this.registers.ah !== prev.ah) this._modifiedRegisters.add("AH");
      if (this.registers.al !== prev.al) this._modifiedRegisters.add("AL");
      if (this.registers.bx !== prev.bx) this._modifiedRegisters.add("BX");
      if (this.registers.bh !== prev.bh) this._modifiedRegisters.add("BH");
      if (this.registers.bl !== prev.bl) this._modifiedRegisters.add("BL");
      if (this.registers.cx !== prev.cx) this._modifiedRegisters.add("CX");
      if (this.registers.ch !== prev.ch) this._modifiedRegisters.add("CH");
      if (this.registers.cl !== prev.cl) this._modifiedRegisters.add("CL");
      if (this.registers.dx !== prev.dx) this._modifiedRegisters.add("DX");
      if (this.registers.dh !== prev.dh) this._modifiedRegisters.add("DH");
      if (this.registers.dl !== prev.dl) this._modifiedRegisters.add("DL");
      if (this.registers.sp !== prev.sp) this._modifiedRegisters.add("SP");
      if (this.registers.bp !== prev.bp) this._modifiedRegisters.add("BP");
      if (this.registers.si !== prev.si) this._modifiedRegisters.add("SI");
      if (this.registers.di !== prev.di) this._modifiedRegisters.add("DI");
      if (this.registers.cs !== prev.cs) this._modifiedRegisters.add("CS");
      if (this.registers.ds !== prev.ds) this._modifiedRegisters.add("DS");
      if (this.registers.ss !== prev.ss) this._modifiedRegisters.add("SS");
      if (this.registers.es !== prev.es) this._modifiedRegisters.add("ES");

      if (
        this._currentInstrIndex >= this._program.instructions.length &&
        this._status === "running"
      ) {
        this.halt();
      }

      this.notify();
      return true;
    } catch (err: unknown) {
      if (err instanceof WaitForKeysSignal) {
        // Suspend execution until a keystroke arrives, then retry this
        // instruction from the start
        this._currentInstrIndex = savedIndex;
        if (this._cycleCount > 0) this._cycleCount--;
        this._awaitingKey = true;
        this.notify();
        return false;
      }
      this._status = "error";
      const msg = err instanceof Error ? err.message : String(err);
      this._messages.push(`Runtime error at line ${instr.sourceLine}: ${msg}`);
      this.notify();
      return false;
    }
  }

  public run(stepDelayMs: number = 0): void {
    if (!this._program) {
      this._messages.push("Compile code before running.");
      this.notify();
      return;
    }

    if (this._status === "halted") {
      this.reset();
    }

    this._stepDelay = Math.max(0, stepDelayMs);
    this._status = "running";
    this.notify();

    const executeCycle = () => {
      if (this._status !== "running" || this._awaitingKey) return;

      // Honor INT 15h/86h timed waits without blocking the main thread
      if (this._waitUntil !== null) {
        const now = Date.now();
        if (now < this._waitUntil) {
          this._runTimer = window.setTimeout(
            executeCycle,
            Math.min(this._waitUntil - now, 50),
          );
          return;
        }
        this._waitUntil = null;
      }

      const hasNext = this.step();
      if (hasNext && this._status === "running" && !this._awaitingKey) {
        this.scheduleNextStep(this._stepDelay);
      }
    };

    executeCycle();
  }

  /** Schedule the next run-loop cycle after `delayMs` (defaults to step delay) */
  private scheduleNextStep(delayMs?: number): void {
    const delay = delayMs ?? this._stepDelay;
    if (this._runTimer !== null) {
      clearTimeout(this._runTimer);
    }
    this._runTimer = window.setTimeout(() => {
      this._runTimer = null;
      if (this._status !== "running" || this._awaitingKey) return;
      // Re-enter the run loop's pacing logic
      this.runContinue();
    }, delay);
  }

  private runContinue(): void {
    const executeCycle = () => {
      if (this._status !== "running" || this._awaitingKey) return;

      if (this._waitUntil !== null) {
        const now = Date.now();
        if (now < this._waitUntil) {
          this._runTimer = window.setTimeout(
            executeCycle,
            Math.min(this._waitUntil - now, 50),
          );
          return;
        }
        this._waitUntil = null;
      }

      const hasNext = this.step();
      if (hasNext && this._status === "running" && !this._awaitingKey) {
        this.scheduleNextStep(this._stepDelay);
      }
    };
    executeCycle();
  }

  public stop(): void {
    if (this._runTimer !== null) {
      clearTimeout(this._runTimer);
      this._runTimer = null;
    }
    if (this._status === "running") {
      this._status = "ready";
    }
    this.notify();
  }

  public reset(): void {
    this.stop();
    this.registers.reset();
    this.flags.reset();
    this.memory.clear();
    this.memory.clearModified();
    this._modifiedRegisters.clear();
    this._ports.clear();
    this.screen.reset();
    this.keyboard.flush();
    this.mouse.hide();
    this._awaitingKey = false;
    this._waitUntil = null;
    this._lineInput = null;
    this._cycleCount = 0;
    // Reload DB/DW initial data if a program is loaded
    if (this._program) {
      for (const entry of this._program.dataEntries) {
        const addr = (this.registers.ds << 4) + entry.offset;
        this.memory.load(addr, entry.bytes);
      }
    }
    // .STACK directive: SP starts at the declared stack size
    if (this._program?.stackSize != null) {
      this.registers.sp = this._program.stackSize & 0xffff;
    } else {
      this.registers.sp = 0xfffe;
    }
    // EXE-style start: push the termination stub address and begin at the
    // entry point so a trailing RET in MAIN returns to HLT
    if (this._program?.terminationStubIp !== undefined) {
      push16(this, this._program.terminationStubIp);
    }
    this._currentInstrIndex = this._program?.entryPoint ?? 0;
    this._status = this._program ? "ready" : "idle";
    this.notify();
  }

  public halt(): void {
    this.stop();
    this._status = "halted";
    this._messages.push(
      "Program finished (HLT / End of instructions reached).",
    );
    this.notify();
  }

  /** Resume execution at a specific IP value (used by RET/RETF/IRET) */
  public jumpToIp(ip: number): void {
    if (!this._program) return;
    const target = ip & 0xffff;
    const idx = this._program.ipToIndex.get(target);
    if (idx !== undefined) {
      this._currentInstrIndex = idx;
      return;
    }
    // Fallback: nearest instruction at or below the given IP
    let bestKey: number | null = null;
    for (const key of this._program.ipToIndex.keys()) {
      if (key <= target && (bestKey === null || key > bestKey)) {
        bestKey = key;
      }
    }
    if (bestKey !== null) {
      this._currentInstrIndex = this._program.ipToIndex.get(bestKey) ?? 0;
    } else {
      this._messages.push(
        `Cannot resume execution at IP ${target.toString(16).toUpperCase()}h`,
      );
      this.notify();
    }
  }

  public jumpTo(target: string | number): void {
    if (!this._program) return;

    if (typeof target === "number") {
      this._currentInstrIndex = target;
      return;
    }

    // Tolerate a trailing colon on jump targets (e.g. "jne label:")
    const clean = target.trim().replace(/:$/, "").toUpperCase();
    if (this._program.labels.has(clean)) {
      const idx = this._program.labels.get(clean);
      if (idx !== undefined) {
        this._currentInstrIndex = idx;
        return;
      }
    }

    const imm = OperandEvaluator.parseImmediate(clean);
    this._currentInstrIndex = imm;
  }

  public handleInterrupt(intNum: number): void {
    // Real INT pushes FLAGS, CS, and the return IP before dispatching
    push16(this, this.flags.raw);
    push16(this, this.registers.cs);
    const nextInstr = this._program?.instructions[this._currentInstrIndex];
    const returnIp = nextInstr
      ? nextInstr.ip
      : (this.registers.ip + 2) & 0xffff;
    push16(this, returnIp);

    try {
      this.dispatchInterrupt(intNum);
    } catch (err: unknown) {
      if (err instanceof WaitForKeysSignal) {
        // Undo the interrupt pushes; the whole INT is retried once a key
        // arrives (step() rolls back and suspends execution)
        pop16(this);
        pop16(this);
        pop16(this);
      }
      throw err;
    }

    // The emulated service handler performs IRET: restore state and
    // continue with the instruction following INT (net stack effect: none).
    // CF and ZF are preserved from the service (they are documented return
    // values of many DOS/BIOS calls); other flags come off the stack.
    const serviceCF = this.flags.CF;
    const serviceZF = this.flags.ZF;
    const retIp = pop16(this);
    const retCs = pop16(this);
    const retFlags = pop16(this);
    this.flags.raw = retFlags;
    this.flags.CF = serviceCF;
    this.flags.ZF = serviceZF;
    this.registers.cs = retCs;
    this.jumpToIp(retIp);
  }

  private dispatchInterrupt(intNum: number): void {
    switch (intNum) {
      case 0x10:
        this.dispatchVideoInterrupt();
        break;
      case 0x11:
        // BIOS equipment list: initial video mode = 80x25 CGA color (bits 5-4)
        this.registers.ax = 0x0020;
        break;
      case 0x12:
        // Memory size: conventional memory in KB
        this.registers.ax = 640;
        break;
      case 0x13:
        this.dispatchDiskInterrupt();
        break;
      case 0x15:
        if (this.registers.ah === 0x86) {
          // Wait CX:DX microseconds (non-blocking: paced by the run loop)
          const micros = this.registers.cx * 0x10000 + this.registers.dx;
          this._waitUntil = Date.now() + Math.min(micros / 1000, 60_000);
          this.flags.CF = false;
        } else {
          this._messages.push(
            `Unhandled INT 15h function AH=${this.registers.ah.toString(16).toUpperCase()}h`,
          );
        }
        break;
      case 0x16:
        this.dispatchKeyboardInterrupt();
        break;
      case 0x19:
        // Reboot: the reference emulator simply stops execution
        this._messages.push("Reboot requested (INT 19h): execution stopped.");
        this.halt();
        break;
      case 0x1a:
        if (this.registers.ah === 0x00) {
          // Clock ticks since midnight (~18.2065 ticks/second)
          const now = new Date();
          const seconds =
            now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
          const ticks = Math.floor(seconds * 18.2065);
          this.registers.cx = (ticks >> 16) & 0xffff;
          this.registers.dx = ticks & 0xffff;
        } else {
          this._messages.push(
            `Unhandled INT 1Ah function AH=${this.registers.ah.toString(16).toUpperCase()}h`,
          );
        }
        break;
      case 0x20:
        // Exit to operating system
        this.halt();
        break;
      case 0x21:
        this.dispatchDosInterrupt();
        break;
      case 0x33:
        this.dispatchMouseInterrupt();
        break;
      default:
        this._messages.push(
          `Unhandled interrupt: INT ${intNum.toString(16).toUpperCase()}h`,
        );
    }
  }

  /** INT 10h — BIOS video services */
  private dispatchVideoInterrupt(): void {
    const regs = this.registers;
    const screen = this.screen;

    switch (regs.ah) {
      case 0x00: {
        // Set video mode (AL)
        try {
          screen.setMode(regs.al);
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : String(err);
          this._messages.push(`INT 10h AH=00h: ${msg}`);
        }
        break;
      }
      case 0x01: {
        // Set text-mode cursor shape (CH=start/bit5 hide, CL=end)
        screen.setCursorShape(regs.ch, regs.cl);
        break;
      }
      case 0x02: {
        // Set cursor position: DH=row, DL=col, BH=page
        screen.setCursorPos(regs.dh, regs.dl, regs.bh);
        break;
      }
      case 0x03: {
        // Get cursor position and size for page BH
        const pos = screen.getCursorPos(regs.bh);
        const shape = screen.getCursorShape(regs.bh);
        regs.dh = pos.row;
        regs.dl = pos.col;
        regs.ch =
          (shape.visible ? shape.startLine : shape.startLine | 0x20) & 0xff;
        regs.cl = shape.endLine;
        break;
      }
      case 0x05: {
        // Select active video page
        try {
          screen.selectPage(regs.al);
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : String(err);
          this._messages.push(`INT 10h AH=05h: ${msg}`);
        }
        break;
      }
      case 0x06:
      case 0x07: {
        // Scroll window up/down; AL=0 clears the whole window
        const dir = regs.ah === 0x06 ? "up" : "down";
        screen.scrollWindow(
          dir,
          regs.al,
          regs.bh,
          regs.cl,
          regs.ch,
          regs.dl,
          regs.dh,
        );
        break;
      }
      case 0x08: {
        // Read character and attribute at cursor of page BH
        const pos = screen.getCursorPos(regs.bh);
        const cell = screen.readCharAt(pos.row, pos.col, regs.bh);
        regs.ah = cell.attribute;
        regs.al = cell.charCode;
        break;
      }
      case 0x09: {
        // Write character + attribute (BL) CX times at cursor of page BH
        const pos = screen.getCursorPos(regs.bh);
        screen.writeCharAt(
          pos.row,
          pos.col,
          regs.al,
          regs.bl,
          regs.cx,
          regs.bh,
        );
        break;
      }
      case 0x0a: {
        // Write character only (keep existing attribute) CX times
        const pos = screen.getCursorPos(regs.bh);
        screen.writeCharAt(pos.row, pos.col, regs.al, null, regs.cx, regs.bh);
        break;
      }
      case 0x0c: {
        // Write pixel: AL=color, CX=x, DX=y
        screen.setPixel(regs.cx, regs.dx, regs.al);
        break;
      }
      case 0x0d: {
        // Read pixel: CX=x, DX=y -> AL
        regs.al = screen.getPixel(regs.cx, regs.dx);
        break;
      }
      case 0x0e: {
        // Teletype output character in AL
        screen.teletype(regs.al);
        break;
      }
      case 0x13: {
        // Write string at ES:BP: AL mode bits, CX length, DH/DL row/col,
        // BL attribute when the string has no embedded attributes
        const startAddr = Memory.resolveAddress(
          this.registers.es,
          this.registers.bp,
        );
        const withAttrs = (regs.al & 0b10) !== 0;
        let row = regs.dh;
        let col = regs.dl;
        for (let i = 0; i < regs.cx; i++) {
          const charCode = this.memory.read8(
            startAddr + i * (withAttrs ? 2 : 1),
          );
          const attr = withAttrs
            ? this.memory.read8(startAddr + i * 2 + 1)
            : regs.bl;
          screen.writeCharAt(row, col, charCode, attr, 1);
          col++;
          if (col >= screen.cols) {
            col = 0;
            row++;
            if (row >= screen.rows) break;
          }
        }
        if ((regs.al & 1) !== 0) {
          screen.setCursorPos(
            Math.min(row, screen.rows - 1),
            Math.min(col, screen.cols - 1),
          );
        }
        break;
      }
      default:
        if (regs.ah === 0x10 && regs.al === 0x03) {
          // AX=1003h: toggle intensity/blinking (stored, rendering ignores blink)
          screen.blinkEnabled = regs.bl === 1;
        } else {
          this._messages.push(
            `Unhandled INT 10h function AH=${regs.ah.toString(16).toUpperCase()}h`,
          );
        }
    }
  }

  /** INT 16h — keyboard services */
  private dispatchKeyboardInterrupt(): void {
    const regs = this.registers;
    switch (regs.ah) {
      case 0x00: {
        // Get keystroke (waits for a key when the buffer is empty)
        const key = this.keyboard.read();
        if (!key) throw new WaitForKeysSignal();
        regs.ah = key.scanCode;
        regs.al = key.ascii;
        break;
      }
      case 0x01: {
        // Check for keystroke: ZF=1 if none, else ZF=0 + AH/AL (kept in buffer)
        const key = this.keyboard.peek();
        if (!key) {
          this.flags.ZF = true;
        } else {
          this.flags.ZF = false;
          regs.ah = key.scanCode;
          regs.al = key.ascii;
        }
        break;
      }
      default:
        this._messages.push(
          `Unhandled INT 16h function AH=${regs.ah.toString(16).toUpperCase()}h`,
        );
    }
  }

  /** INT 13h — disk services on virtual 1.44 MB floppies */
  private dispatchDiskInterrupt(): void {
    const regs = this.registers;

    if (regs.ah === 0x00) {
      // Reset disk system: always succeeds
      regs.ah = 0x00;
      this.flags.CF = false;
      return;
    }

    if (regs.ah !== 0x02 && regs.ah !== 0x03) {
      this._messages.push(
        `Unhandled INT 13h function AH=${regs.ah.toString(16).toUpperCase()}h`,
      );
      return;
    }

    // AH=02h read / AH=03h write sectors
    const drive = regs.dl;
    const count = regs.al;
    const sector = regs.cl & 0x3f; // sector number (1..18)
    const cylinder = regs.ch;
    const head = regs.dh;

    const fail = (code: number): void => {
      this.flags.CF = true;
      regs.ah = code;
      regs.al = 0;
    };

    if (drive > 3 || count === 0 || sector < 1 || sector > 18 || head > 1) {
      fail(0x01); // invalid command/parameter
      return;
    }

    const lba = (cylinder * 2 + head) * 18 + (sector - 1);
    const byteOffset = lba * 512;
    const total = count * 512;
    if (byteOffset + total > FLOPPY_BYTES) {
      fail(0x04); // sector not found
      return;
    }

    const disk = this.floppies[drive];
    if (!disk) {
      fail(0x01);
      return;
    }

    const bufferAddr = Memory.resolveAddress(
      this.registers.es,
      this.registers.bx,
    );
    if (regs.ah === 0x02) {
      for (let i = 0; i < total; i++) {
        this.memory.write8(bufferAddr + i, disk[byteOffset + i] ?? 0);
      }
    } else {
      for (let i = 0; i < total; i++) {
        disk[byteOffset + i] = this.memory.read8(bufferAddr + i);
      }
    }

    regs.ah = 0x00; // success
    regs.al = count;
    this.flags.CF = false;
  }

  /** INT 33h — mouse driver */
  private dispatchMouseInterrupt(): void {
    const regs = this.registers;
    switch (regs.ax & 0xff) {
      case 0x00: {
        const result = this.mouse.initialize();
        regs.ax = result.success ? 0xffff : 0x0000;
        regs.bx = result.buttons;
        break;
      }
      case 0x01:
        this.mouse.show();
        break;
      case 0x02:
        this.mouse.hide();
        break;
      case 0x03: {
        const status = this.mouse.getStatus();
        // In graphics 320x200 mode coordinates are reported doubled
        const scale = this.screen.isTextMode ? 1 : 2;
        regs.cx = status.x * scale;
        regs.dx = status.y * scale;
        regs.bx = status.buttons;
        break;
      }
      default:
        this._messages.push(
          `Unhandled INT 33h function AX=${regs.ax.toString(16).toUpperCase()}h`,
        );
    }
  }

  /** Read an ASCIZ (NUL-terminated) string from memory */
  private readAsciiz(segment: number, offset: number): string {
    let out = "";
    const base = Memory.resolveAddress(segment, offset);
    for (let i = 0; i < 260; i++) {
      const byte = this.memory.read8(base + i);
      if (byte === 0) break;
      out += String.fromCharCode(byte);
    }
    return out;
  }

  /**
   * Run a DOS file-system call, mapping DosError to CF set + AX = error code.
   * On success CF is cleared and AX may be set by the callback.
   */
  private dosCall(fn: () => void): void {
    try {
      fn();
      this.flags.CF = false;
    } catch (err: unknown) {
      if (err instanceof DosError) {
        this.flags.CF = true;
        this.registers.ax = err.code;
      } else {
        throw err;
      }
    }
  }

  /** INT 21h — DOS services */
  private dispatchDosInterrupt(): void {
    const regs = this.registers;
    switch (regs.ah) {
      case 0x01: {
        // Read character from standard input with echo
        const key = this.keyboard.read();
        if (!key) throw new WaitForKeysSignal();
        regs.al = key.ascii;
        this.screen.teletype(key.ascii); // echo
        break;
      }
      case 0x02: {
        // Write character in DL to the console (screen); AL = DL after
        this.screen.teletype(regs.dl);
        regs.al = regs.dl;
        break;
      }
      case 0x05: {
        // Printer output — accepted silently (no printer emulated)
        regs.al = regs.dl;
        break;
      }
      case 0x06: {
        // Direct console I/O
        if (regs.dl === 0xff) {
          const key = this.keyboard.peek();
          if (!key) {
            regs.al = 0;
            this.flags.ZF = true;
          } else {
            this.keyboard.read();
            regs.al = key.ascii;
            this.flags.ZF = false;
          }
        } else {
          this.screen.teletype(regs.dl);
          regs.al = regs.dl;
        }
        break;
      }
      case 0x07:
      case 0x08: {
        // Direct character input without echo (waits for a key)
        const key = this.keyboard.read();
        if (!key) throw new WaitForKeysSignal();
        regs.al = key.ascii;
        break;
      }
      case 0x09: {
        // Print $-terminated string at DS:DX onto the screen
        const startAddr = Memory.resolveAddress(regs.ds, regs.dx);
        let offset = 0;
        while (offset < 1000) {
          const byte = this.memory.read8(startAddr + offset);
          if (byte === 0x24 || byte === 0) break; // '$' or null
          this.screen.teletype(byte);
          offset++;
        }
        break;
      }
      case 0x0a: {
        // Buffered line input at DS:DX: [max][count][chars...][CR]
        const addr = Memory.resolveAddress(regs.ds, regs.dx);
        if (!this._lineInput || this._lineInput.bufferAddr !== addr) {
          this._lineInput = {
            bufferAddr: addr,
            maxSize: this.memory.read8(addr),
            chars: [],
          };
        }
        const li = this._lineInput;
        const key = this.keyboard.read();
        if (!key) throw new WaitForKeysSignal();

        if (key.ascii === 0x0d) {
          // Enter: finalize the buffer per spec
          this.memory.write8(addr + 1, li.chars.length);
          for (let i = 0; i < li.chars.length; i++) {
            this.memory.write8(addr + 2 + i, li.chars[i] ?? 0);
          }
          this.memory.write8(addr + 2 + li.chars.length, 0x0d);
          this.screen.teletype(0x0d);
          this.screen.teletype(0x0a);
          this._lineInput = null;
          // Instruction completes normally
        } else if (key.ascii === 0x08) {
          if (li.chars.length > 0) {
            li.chars.pop();
            this.screen.teletype(0x08);
            this.screen.teletype(0x20);
            this.screen.teletype(0x08);
          }
          throw new WaitForKeysSignal(); // keep collecting
        } else if (key.ascii >= 0x20 && li.chars.length < li.maxSize) {
          li.chars.push(key.ascii);
          this.screen.teletype(key.ascii);
          throw new WaitForKeysSignal(); // keep collecting
        } else {
          throw new WaitForKeysSignal(); // ignore disallowed keys
        }
        break;
      }
      case 0x0b: {
        // Input status: AL = 00h none, FFh available
        regs.al = this.keyboard.hasKey() ? 0xff : 0x00;
        break;
      }
      case 0x0c: {
        // Flush keyboard buffer, then run sub-function in AL
        this.keyboard.flush();
        const sub = regs.al;
        if ([0x01, 0x06, 0x07, 0x08, 0x0a].includes(sub)) {
          regs.ah = sub;
          this.dispatchDosInterrupt();
        }
        break;
      }
      case 0x0e: {
        // Select default drive; report the number of valid drives
        try {
          this.dosFs.selectDrive(regs.dl);
        } catch {
          /* invalid drive: fall through */
        }
        regs.al = 0x03; // drives A:-C:
        break;
      }
      case 0x19: {
        // Current default drive (0=A:)
        regs.al = this.dosFs.getCurrentDriveNumber();
        break;
      }
      case 0x25: {
        // Set interrupt vector AL -> 0000h:(AL*4)
        const addr = regs.al * 4;
        this.memory.write16(addr, regs.dx);
        this.memory.write16(addr + 2, regs.ds);
        break;
      }
      case 0x2a: {
        // Get system date
        const now = new Date();
        regs.cx = now.getFullYear();
        regs.dh = now.getMonth() + 1;
        regs.dl = now.getDate();
        regs.al = now.getDay(); // 0 = Sunday
        break;
      }
      case 0x2c: {
        // Get system time
        const now = new Date();
        regs.ch = now.getHours();
        regs.cl = now.getMinutes();
        regs.dh = now.getSeconds();
        regs.dl = Math.floor(now.getMilliseconds() / 10);
        break;
      }
      case 0x35: {
        // Get interrupt vector AL -> ES:BX
        const addr = regs.al * 4;
        regs.bx = this.memory.read16(addr);
        regs.es = this.memory.read16(addr + 2);
        break;
      }
      case 0x39:
        this.dosCall(() =>
          this.dosFs.makeDir(this.readAsciiz(regs.ds, regs.dx)),
        );
        break;
      case 0x3a:
        this.dosCall(() =>
          this.dosFs.removeDir(this.readAsciiz(regs.ds, regs.dx)),
        );
        break;
      case 0x3b:
        this.dosCall(() =>
          this.dosFs.changeDir(this.readAsciiz(regs.ds, regs.dx)),
        );
        break;
      case 0x3c:
        this.dosCall(() => {
          regs.ax = this.dosFs.createFile(
            this.readAsciiz(regs.ds, regs.dx),
            regs.cx,
          );
        });
        break;
      case 0x3d:
        this.dosCall(() => {
          regs.ax = this.dosFs.openFile(
            this.readAsciiz(regs.ds, regs.dx),
            regs.al,
          );
        });
        break;
      case 0x3e:
        this.dosCall(() => this.dosFs.closeFile(regs.bx));
        break;
      case 0x3f:
        this.dosCall(() => {
          const bytes = this.dosFs.readFile(regs.bx, regs.cx);
          const dest = Memory.resolveAddress(regs.ds, regs.dx);
          for (let i = 0; i < bytes.length; i++) {
            this.memory.write8(dest + i, bytes[i] ?? 0);
          }
          regs.ax = bytes.length;
        });
        break;
      case 0x40:
        this.dosCall(() => {
          const src = Memory.resolveAddress(regs.ds, regs.dx);
          const data = this.memory.getBytes(src, regs.cx);
          regs.ax = this.dosFs.writeFile(regs.bx, data);
        });
        break;
      case 0x41:
        this.dosCall(() =>
          this.dosFs.deleteFile(this.readAsciiz(regs.ds, regs.dx)),
        );
        break;
      case 0x42:
        this.dosCall(() => {
          const offset = regs.cx * 0x10000 + regs.dx;
          const pos = this.dosFs.seek(regs.bx, regs.al, offset);
          regs.dx = (pos >> 16) & 0xffff;
          regs.ax = pos & 0xffff;
        });
        break;
      case 0x47:
        this.dosCall(() => {
          const path = this.dosFs.getCurrentDir(regs.dl);
          const dest = Memory.resolveAddress(regs.ds, this.registers.si);
          for (let i = 0; i < path.length; i++) {
            this.memory.write8(dest + i, path.charCodeAt(i));
          }
          this.memory.write8(dest + path.length, 0);
          regs.al = 0x00;
        });
        break;
      case 0x56:
        this.dosCall(() =>
          this.dosFs.renameFile(
            this.readAsciiz(regs.ds, regs.dx),
            this.readAsciiz(this.registers.es, this.registers.di),
          ),
        );
        break;
      case 0x4c: {
        // Exit program
        this.halt();
        break;
      }
      default:
        this._messages.push(
          `Unhandled INT 21h function AH=${regs.ah.toString(16).toUpperCase()}h`,
        );
    }
  }

  public clearMessages(): void {
    this._messages = [];
    this.notify();
  }
}

// Global Singleton CPU Instance
export const cpuInstance = new CPU();
