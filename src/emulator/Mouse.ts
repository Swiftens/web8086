// ─── Mouse ───────────────────────────────────────────────────────────────────

/**
 * Virtual mouse driver state (INT 33h). Coordinates are reported in the
 * emulated video coordinate space; button bit 0 = left, bit 1 = right.
 */
export class Mouse {
  public visible = false;
  public x = 0;
  public y = 0;
  public buttons = 0;

  /** AX=0000: initialize — hides any pointer, reports success */
  public initialize(): { success: boolean; buttons: number } {
    this.visible = false;
    return { success: true, buttons: 2 };
  }

  /** AX=0001 */
  public show(): void {
    this.visible = true;
  }

  /** AX=0002 */
  public hide(): void {
    this.visible = false;
  }

  /** AX=0003: current position and button state */
  public getStatus(): { x: number; y: number; buttons: number } {
    return { x: this.x, y: this.y, buttons: this.buttons };
  }

  /** Update from a pointer event over the screen (screen-local coordinates) */
  public setPosition(x: number, y: number): void {
    this.x = Math.max(0, Math.round(x));
    this.y = Math.max(0, Math.round(y));
  }

  public setButtons(down: boolean, rightDown: boolean): void {
    this.buttons = (down ? 1 : 0) | (rightDown ? 2 : 0);
  }
}
