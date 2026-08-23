export class Registers {
  // General Purpose (16-bit)
  private _ax: number = 0;
  private _bx: number = 0;
  private _cx: number = 0;
  private _dx: number = 0;

  // Pointer & Index
  private _sp: number = 0xfffe;
  private _bp: number = 0;
  private _si: number = 0;
  private _di: number = 0;
  private _ip: number = 0x0100; // standard COM default offset or 0x0000

  // Segment Registers
  private _cs: number = 0x0700;
  private _ds: number = 0x0700;
  private _ss: number = 0x0700;
  private _es: number = 0x0700;

  constructor() {
    this.reset();
  }

  // ─── AX, AH, AL ─────────────────────────────────────────────────────────────
  public get ax(): number { return this._ax; }
  public set ax(v: number) { this._ax = v & 0xffff; }
  public get ah(): number { return (this._ax >> 8) & 0xff; }
  public set ah(v: number) { this._ax = (this._ax & 0x00ff) | ((v & 0xff) << 8); }
  public get al(): number { return this._ax & 0xff; }
  public set al(v: number) { this._ax = (this._ax & 0xff00) | (v & 0xff); }

  // ─── BX, BH, BL ─────────────────────────────────────────────────────────────
  public get bx(): number { return this._bx; }
  public set bx(v: number) { this._bx = v & 0xffff; }
  public get bh(): number { return (this._bx >> 8) & 0xff; }
  public set bh(v: number) { this._bx = (this._bx & 0x00ff) | ((v & 0xff) << 8); }
  public get bl(): number { return this._bx & 0xff; }
  public set bl(v: number) { this._bx = (this._bx & 0xff00) | (v & 0xff); }

  // ─── CX, CH, CL ─────────────────────────────────────────────────────────────
  public get cx(): number { return this._cx; }
  public set cx(v: number) { this._cx = v & 0xffff; }
  public get ch(): number { return (this._cx >> 8) & 0xff; }
  public set ch(v: number) { this._cx = (this._cx & 0x00ff) | ((v & 0xff) << 8); }
  public get cl(): number { return this._cx & 0xff; }
  public set cl(v: number) { this._cx = (this._cx & 0xff00) | (v & 0xff); }

  // ─── DX, DH, DL ─────────────────────────────────────────────────────────────
  public get dx(): number { return this._dx; }
  public set dx(v: number) { this._dx = v & 0xffff; }
  public get dh(): number { return (this._dx >> 8) & 0xff; }
  public set dh(v: number) { this._dx = (this._dx & 0x00ff) | ((v & 0xff) << 8); }
  public get dl(): number { return this._dx & 0xff; }
  public set dl(v: number) { this._dx = (this._dx & 0xff00) | (v & 0xff); }

  // ─── Pointer & Index ────────────────────────────────────────────────────────
  public get sp(): number { return this._sp; }
  public set sp(v: number) { this._sp = v & 0xffff; }

  public get bp(): number { return this._bp; }
  public set bp(v: number) { this._bp = v & 0xffff; }

  public get si(): number { return this._si; }
  public set si(v: number) { this._si = v & 0xffff; }

  public get di(): number { return this._di; }
  public set di(v: number) { this._di = v & 0xffff; }

  public get ip(): number { return this._ip; }
  public set ip(v: number) { this._ip = v & 0xffff; }

  // ─── Segment Registers ──────────────────────────────────────────────────────
  public get cs(): number { return this._cs; }
  public set cs(v: number) { this._cs = v & 0xffff; }

  public get ds(): number { return this._ds; }
  public set ds(v: number) { this._ds = v & 0xffff; }

  public get ss(): number { return this._ss; }
  public set ss(v: number) { this._ss = v & 0xffff; }

  public get es(): number { return this._es; }
  public set es(v: number) { this._es = v & 0xffff; }

  // ─── Generic Dynamic Accessors ──────────────────────────────────────────────
  public getByName(name: string): number {
    const reg = name.toUpperCase().trim();
    switch (reg) {
      case "AX": return this.ax;
      case "AH": return this.ah;
      case "AL": return this.al;
      case "BX": return this.bx;
      case "BH": return this.bh;
      case "BL": return this.bl;
      case "CX": return this.cx;
      case "CH": return this.ch;
      case "CL": return this.cl;
      case "DX": return this.dx;
      case "DH": return this.dh;
      case "DL": return this.dl;
      case "SP": return this.sp;
      case "BP": return this.bp;
      case "SI": return this.si;
      case "DI": return this.di;
      case "IP": return this.ip;
      case "CS": return this.cs;
      case "DS": return this.ds;
      case "SS": return this.ss;
      case "ES": return this.es;
      default:
        throw new Error(`Unknown register: ${name}`);
    }
  }

  public setByName(name: string, value: number): void {
    const reg = name.toUpperCase().trim();
    switch (reg) {
      case "AX": this.ax = value; break;
      case "AH": this.ah = value; break;
      case "AL": this.al = value; break;
      case "BX": this.bx = value; break;
      case "BH": this.bh = value; break;
      case "BL": this.bl = value; break;
      case "CX": this.cx = value; break;
      case "CH": this.ch = value; break;
      case "CL": this.cl = value; break;
      case "DX": this.dx = value; break;
      case "DH": this.dh = value; break;
      case "DL": this.dl = value; break;
      case "SP": this.sp = value; break;
      case "BP": this.bp = value; break;
      case "SI": this.si = value; break;
      case "DI": this.di = value; break;
      case "IP": this.ip = value; break;
      case "CS": this.cs = value; break;
      case "DS": this.ds = value; break;
      case "SS": this.ss = value; break;
      case "ES": this.es = value; break;
      default:
        throw new Error(`Unknown register: ${name}`);
    }
  }

  public is8Bit(name: string): boolean {
    const r = name.toUpperCase().trim();
    return ["AH", "AL", "BH", "BL", "CH", "CL", "DH", "DL"].includes(r);
  }

  public is16Bit(name: string): boolean {
    const r = name.toUpperCase().trim();
    return [
      "AX", "BX", "CX", "DX",
      "SP", "BP", "SI", "DI", "IP",
      "CS", "DS", "SS", "ES"
    ].includes(r);
  }

  public isSegment(name: string): boolean {
    const r = name.toUpperCase().trim();
    return ["CS", "DS", "SS", "ES"].includes(r);
  }

  public reset(): void {
    this._ax = 0;
    this._bx = 0;
    this._cx = 0;
    this._dx = 0;
    this._sp = 0xfffe;
    this._bp = 0;
    this._si = 0;
    this._di = 0;
    this._ip = 0x0100;
    this._cs = 0x0700;
    this._ds = 0x0700;
    this._ss = 0x0700;
    this._es = 0x0700;
  }
}
