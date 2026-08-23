// ─── Errors ──────────────────────────────────────────────────────────────────

/** DOS error codes (AX on failure, CF set) */
export const DOS_ERR = {
  FILE_NOT_FOUND: 2,
  PATH_NOT_FOUND: 3,
  TOO_MANY_OPEN: 4,
  ACCESS_DENIED: 5,
  INVALID_HANDLE: 6,
  INVALID_DRIVE: 15,
} as const;

export class DosError extends Error {
  public readonly code: number;

  constructor(code: number, message: string) {
    super(message);
    this.code = code;
  }
}

// ─── Types ───────────────────────────────────────────────────────────────────

interface DosNode {
  name: string; // uppercase 8.3 name (with extension)
  isDirectory: boolean;
  data: Uint8Array;
  attribute: number;
  children: Map<string, DosNode>;
}

interface OpenHandle {
  node: DosNode;
  position: number;
  mode: number; // 0=read, 1=write, 2=read/write
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

const NAME_CHARS = /^[A-Z0-9_$#&@!%(){}'`~^-]+$/;

/** Validate one 8.3 path segment; returns {name, ext} combined as "NAME.EXT" */
function validateSegment(raw: string): string {
  const seg = raw.toUpperCase();
  if (seg === "." || seg === "..") return seg;
  if (seg.length === 0)
    throw new DosError(DOS_ERR.PATH_NOT_FOUND, "Empty path segment");
  const dot = seg.indexOf(".");
  const base = dot === -1 ? seg : seg.substring(0, dot);
  const ext = dot === -1 ? "" : seg.substring(dot + 1);
  if (base.length === 0 || base.length > 8 || ext.length > 3) {
    throw new DosError(DOS_ERR.PATH_NOT_FOUND, `Invalid 8.3 name '${raw}'`);
  }
  if (ext.includes(".")) {
    throw new DosError(DOS_ERR.PATH_NOT_FOUND, `Invalid 8.3 name '${raw}'`);
  }
  if (!NAME_CHARS.test(base) || (ext !== "" && !NAME_CHARS.test(ext))) {
    throw new DosError(
      DOS_ERR.PATH_NOT_FOUND,
      `Invalid characters in '${raw}'`,
    );
  }
  return ext ? `${base}.${ext}` : base;
}

function makeDirectory(name: string): DosNode {
  return {
    name,
    isDirectory: true,
    data: new Uint8Array(0),
    attribute: 0x10,
    children: new Map(),
  };
}

function makeFile(name: string, attribute = 0x20): DosNode {
  return {
    name,
    isDirectory: false,
    data: new Uint8Array(0),
    attribute,
    children: new Map(),
  };
}

// ─── DosFileSystem ───────────────────────────────────────────────────────────

/**
 * In-memory virtual DOS file system with A:/B:/C: drives, 8.3 names,
 * per-drive current directories, and an open-file handle table.
 */
export class DosFileSystem {
  private drives = new Map<string, DosNode>();
  private currentDirs = new Map<string, string[]>();
  private currentDrive = "A";
  private handles: (OpenHandle | null)[] = [];

  private static readonly MAX_HANDLES = 20;

  constructor() {
    for (const drive of ["A", "B", "C"]) {
      this.drives.set(drive, makeDirectory(`${drive}:`));
      this.currentDirs.set(drive, []);
    }
  }

  // ── Path handling ──────────────────────────────────────────────────────────

  /** Split a path into drive letter and normalized absolute segment list */
  private resolveParts(path: string): { drive: string; parts: string[] } {
    let rest = path.trim();
    let drive = this.currentDrive;

    const driveMatch = /^([A-Za-z]):(.*)$/.exec(rest);
    if (driveMatch) {
      drive = (driveMatch[1] ?? "").toUpperCase();
      rest = driveMatch[2] ?? "";
    }
    if (!this.drives.has(drive)) {
      throw new DosError(DOS_ERR.INVALID_DRIVE, `Invalid drive ${drive}:`);
    }

    const segments = rest.split(/[\\/]/).filter((s) => s.length > 0);
    const parts = [...(this.currentDirs.get(drive) ?? [])];
    for (const seg of segments) {
      const validated = validateSegment(seg);
      if (validated === ".") continue;
      if (validated === "..") {
        if (parts.length === 0) {
          throw new DosError(DOS_ERR.PATH_NOT_FOUND, "Path above root");
        }
        parts.pop();
      } else {
        parts.push(validated);
      }
    }
    return { drive, parts };
  }

  /** Walk to the parent directory of the given parts */
  private walkParent(drive: string, parts: string[]): DosNode {
    const root = this.drives.get(drive);
    if (!root)
      throw new DosError(DOS_ERR.INVALID_DRIVE, `Invalid drive ${drive}:`);
    let node: DosNode = root;
    for (let i = 0; i < parts.length - 1; i++) {
      const next: DosNode | undefined = node.children.get(parts[i] ?? "");
      if (!next || !next.isDirectory) {
        throw new DosError(
          DOS_ERR.PATH_NOT_FOUND,
          `Directory not found: ${parts[i]}`,
        );
      }
      node = next;
    }
    return node;
  }

  private lookup(drive: string, parts: string[]): DosNode | undefined {
    if (parts.length === 0) return this.drives.get(drive);
    const parent = this.walkParent(drive, parts);
    return parent.children.get(parts[parts.length - 1] ?? "");
  }

  // ── Directory operations ───────────────────────────────────────────────────

  /** INT 21h AH=39h */
  public makeDir(path: string): void {
    const { drive, parts } = this.resolveParts(path);
    if (parts.length === 0)
      throw new DosError(DOS_ERR.ACCESS_DENIED, "Cannot create root");
    const parent = this.walkParent(drive, parts);
    const name = parts[parts.length - 1] ?? "";
    if (parent.children.has(name)) {
      throw new DosError(DOS_ERR.ACCESS_DENIED, `Already exists: ${name}`);
    }
    parent.children.set(name, makeDirectory(name));
  }

  /** INT 21h AH=3Ah — directory must be empty */
  public removeDir(path: string): void {
    const { drive, parts } = this.resolveParts(path);
    if (parts.length === 0)
      throw new DosError(DOS_ERR.ACCESS_DENIED, "Cannot remove root");
    const parent = this.walkParent(drive, parts);
    const name = parts[parts.length - 1] ?? "";
    const node = parent.children.get(name);
    if (!node || !node.isDirectory) {
      throw new DosError(
        DOS_ERR.FILE_NOT_FOUND,
        `Directory not found: ${name}`,
      );
    }
    if (node.children.size > 0) {
      throw new DosError(DOS_ERR.ACCESS_DENIED, "Directory not empty");
    }
    parent.children.delete(name);
  }

  /** INT 21h AH=3Bh */
  public changeDir(path: string): void {
    const { drive, parts } = this.resolveParts(path);
    const node = this.lookup(drive, parts);
    if (!node || !node.isDirectory) {
      throw new DosError(
        DOS_ERR.PATH_NOT_FOUND,
        `Directory not found: ${path}`,
      );
    }
    this.currentDirs.set(drive, parts);
  }

  /** INT 21h AH=47h — current directory path without drive or leading slash */
  public getCurrentDir(driveLetter?: number): string {
    let drive = this.currentDrive;
    if (driveLetter !== undefined && driveLetter !== 0) {
      drive = String.fromCharCode(0x40 + driveLetter).toUpperCase();
    }
    const parts = this.currentDirs.get(drive) ?? [];
    return parts.join(String.fromCharCode(92));
  }

  /** INT 21h AH=0Eh/19h helpers */
  public selectDrive(driveNumber: number): void {
    const drive = String.fromCharCode(0x41 + driveNumber).toUpperCase();
    if (!this.drives.has(drive)) {
      throw new DosError(DOS_ERR.INVALID_DRIVE, `Invalid drive ${drive}:`);
    }
    this.currentDrive = drive;
  }

  public getCurrentDriveNumber(): number {
    return this.currentDrive.charCodeAt(0) - 0x41;
  }

  // ── File operations ────────────────────────────────────────────────────────

  /** INT 21h AH=3Ch — create or truncate; returns handle */
  public createFile(path: string, attribute = 0x20): number {
    const { drive, parts } = this.resolveParts(path);
    if (parts.length === 0)
      throw new DosError(DOS_ERR.ACCESS_DENIED, "Invalid file name");
    const parent = this.walkParent(drive, parts);
    const name = parts[parts.length - 1] ?? "";
    const existing = parent.children.get(name);
    if (existing && existing.isDirectory) {
      throw new DosError(DOS_ERR.ACCESS_DENIED, `Is a directory: ${name}`);
    }
    const file = makeFile(name, attribute); // truncates if it existed
    parent.children.set(name, file);
    return this.allocHandle(file, 2);
  }

  /** INT 21h AH=3Dh — open existing; mode 0=read, 1=write, 2=read/write */
  public openFile(path: string, mode: number): number {
    const { drive, parts } = this.resolveParts(path);
    const node = this.lookup(drive, parts);
    if (!node || node.isDirectory) {
      throw new DosError(DOS_ERR.FILE_NOT_FOUND, `File not found: ${path}`);
    }
    return this.allocHandle(node, mode);
  }

  private allocHandle(node: DosNode, mode: number): number {
    for (let i = 0; i < DosFileSystem.MAX_HANDLES; i++) {
      if (this.handles[i] === undefined || this.handles[i] === null) {
        this.handles[i] = { node, position: 0, mode };
        return i;
      }
    }
    throw new DosError(DOS_ERR.TOO_MANY_OPEN, "Too many open files");
  }

  private getHandle(handle: number): OpenHandle {
    const h = this.handles[handle];
    if (!h)
      throw new DosError(DOS_ERR.INVALID_HANDLE, `Invalid handle ${handle}`);
    return h;
  }

  /** INT 21h AH=3Eh */
  public closeFile(handle: number): void {
    const h = this.getHandle(handle);
    this.handles[handle] = null;
    void h;
  }

  /** INT 21h AH=3Fh — returns bytes actually read (0 at EOF) */
  public readFile(handle: number, count: number): Uint8Array {
    const h = this.getHandle(handle);
    if (h.mode === 1)
      throw new DosError(DOS_ERR.ACCESS_DENIED, "File not open for reading");
    const end = Math.min(h.node.data.length, h.position + Math.max(0, count));
    const out = h.node.data.slice(h.position, end);
    h.position = end;
    return out;
  }

  /** INT 21h AH=40h — returns bytes written; CX=0 truncates/extends */
  public writeFile(handle: number, data: Uint8Array): number {
    const h = this.getHandle(handle);
    if (h.mode === 0)
      throw new DosError(DOS_ERR.ACCESS_DENIED, "File not open for writing");
    const end = h.position + data.length;
    if (end > h.node.data.length) {
      const grown = new Uint8Array(end);
      grown.set(h.node.data);
      h.node.data = grown;
    }
    h.node.data.set(data, h.position);
    h.position = end;
    return data.length;
  }

  /** INT 21h AH=41h */
  public deleteFile(path: string): void {
    const { drive, parts } = this.resolveParts(path);
    if (parts.length === 0)
      throw new DosError(DOS_ERR.ACCESS_DENIED, "Invalid file name");
    const parent = this.walkParent(drive, parts);
    const name = parts[parts.length - 1] ?? "";
    const node = parent.children.get(name);
    if (!node || node.isDirectory) {
      throw new DosError(DOS_ERR.FILE_NOT_FOUND, `File not found: ${name}`);
    }
    parent.children.delete(name);
  }

  /** INT 21h AH=42h — origin 0=start, 1=current, 2=end; returns new position */
  public seek(handle: number, origin: number, offset: number): number {
    const h = this.getHandle(handle);
    let base: number;
    if (origin === 0) base = 0;
    else if (origin === 1) base = h.position;
    else if (origin === 2) base = h.node.data.length;
    else throw new DosError(DOS_ERR.ACCESS_DENIED, "Invalid seek origin");
    h.position = Math.max(0, base + offset);
    return h.position;
  }

  /** INT 21h AH=56h — rename/move within the same drive */
  public renameFile(oldPath: string, newPath: string): void {
    const src = this.resolveParts(oldPath);
    const dst = this.resolveParts(newPath);
    if (src.drive !== dst.drive) {
      throw new DosError(
        DOS_ERR.ACCESS_DENIED,
        "Rename across drives not allowed",
      );
    }
    const node = this.lookup(src.drive, src.parts);
    if (!node || node.isDirectory) {
      throw new DosError(DOS_ERR.FILE_NOT_FOUND, `File not found: ${oldPath}`);
    }
    if (dst.parts.length === 0)
      throw new DosError(DOS_ERR.ACCESS_DENIED, "Invalid name");
    const dstParent = this.walkParent(dst.drive, dst.parts);
    const dstName = dst.parts[dst.parts.length - 1] ?? "";
    if (dstParent.children.has(dstName)) {
      throw new DosError(DOS_ERR.ACCESS_DENIED, `Already exists: ${dstName}`);
    }
    const srcParent = this.walkParent(src.drive, src.parts);
    srcParent.children.delete(src.parts[src.parts.length - 1] ?? "");
    node.name = dstName;
    dstParent.children.set(dstName, node);
  }
}
