import { Injectable, signal } from '@angular/core';

const STORAGE_KEY = 'll.letter-shortcuts';

/**
 * Whether shortcuts made of plain letters (N then P) run, kept in this browser.
 *
 * WCAG 2.1.4 asks for a way to turn them off: speech input and an accidental
 * key press can both set one off. Ctrl+K has a modifier, so it always works.
 */
@Injectable({ providedIn: 'root' })
export class LetterShortcutsService {
  private readonly on = signal(readStored());

  readonly enabled = this.on.asReadonly();

  setEnabled(enabled: boolean): void {
    this.on.set(enabled);
    try {
      localStorage.setItem(STORAGE_KEY, String(enabled));
    } catch {
      // Storage unavailable or full: the choice lasts for this visit only.
    }
  }
}

function readStored(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) !== 'false';
  } catch {
    return true;
  }
}
