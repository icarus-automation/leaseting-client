import { DOCUMENT, inject, type Signal } from '@angular/core';
import { injectHotkeys } from '@tanstack/angular-hotkeys';

import { LetterShortcutsService } from '../../core/shortcuts/letter-shortcuts.service';
import type { Command } from './commands';

/** A form dialog, a confirm, or a drawer: anything that covers the page. */
const OPEN_OVERLAY = '[aria-modal="true"], .p-overlay-mask';

/**
 * Ctrl+K (or ⌘K) opens and closes the palette from anywhere, text fields
 * included. A command's own letters run it from the page: not while typing,
 * not over an open dialog, and not when the person has turned them off.
 *
 * The one file that knows the hotkey library. Call in an injection context.
 */
export function injectCommandHotkeys(options: {
  commands: Signal<readonly Command[]>;
  run: (command: Command) => void;
  togglePalette: () => void;
}): void {
  const document = inject(DOCUMENT);
  const letters = inject(LetterShortcutsService);

  injectHotkeys([
    { hotkey: 'Control+K', callback: options.togglePalette },
    { hotkey: 'Meta+K', callback: options.togglePalette },
  ]);

  injectHotkeys(
    () =>
      options.commands().flatMap((command) =>
        command.keys
          ? {
              hotkey: command.keys,
              callback: () => {
                if (!document.querySelector(OPEN_OVERLAY)) options.run(command);
              },
            }
          : [],
      ),
    () => ({ enabled: letters.enabled() }),
  );
}
