import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  signal,
  viewChild,
  viewChildren,
} from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { Router } from '@angular/router';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { A11yModule } from '@angular/cdk/a11y';
import { catchError, debounceTime, distinctUntilChanged, map, of, switchMap } from 'rxjs';
import Fuse from 'fuse.js';

import { AuthService } from '../../core/auth/auth.service';
import { LetterShortcutsService } from '../../core/shortcuts/letter-shortcuts.service';
import { ResidentsService } from '../../modules/residents/services/residents.service';
import { Avatar } from '../../shared/ui/avatar/avatar';
import { PIcon } from '../../shared/ui/icon/icon';
import type { IconName } from '../../shared/ui/icon/icon-set';
import { hasEveryWord } from '../../shared/utils/text-search.util';
import { injectCommandHotkeys } from './command-hotkeys';
import { CommandPaletteService } from './command-palette.service';
import { availableCommands, type Command, type CommandKeys } from './commands';

interface PaletteItem {
  id: string;
  label: string;
  hint?: string;
  /** Null for a tenant, who shows as their avatar instead. */
  icon: IconName | null;
  photoUrl?: string | null;
  group: string;
  keys?: CommandKeys;
  run: () => void;
}

@Component({
  selector: 'app-command-palette',
  imports: [A11yModule, Avatar, PIcon],
  templateUrl: './command-palette.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CommandPalette {
  private readonly palette = inject(CommandPaletteService);
  private readonly router = inject(Router);
  private readonly document = inject(DOCUMENT);
  private readonly auth = inject(AuthService);
  private readonly residents = inject(ResidentsService);
  private readonly letterShortcuts = inject(LetterShortcutsService);

  private readonly commands = computed(() => availableCommands(this.auth));

  private readonly fuse = computed(
    () =>
      new Fuse(this.commands(), {
        keys: [
          { name: 'label', weight: 0.7 },
          { name: 'keywords', weight: 0.3 },
        ],
        threshold: 0.4,
        ignoreLocation: true,
      }),
  );

  private readonly canSearchResidents = computed(() => this.auth.can('residents:view'));

  readonly isOpen = this.palette.isOpen;
  readonly query = signal('');
  readonly activeIndex = signal(0);

  private readonly searchInput = viewChild<ElementRef<HTMLInputElement>>('searchInput');
  private readonly resultList = viewChild<ElementRef<HTMLElement>>('resultList');
  private readonly options = viewChildren<ElementRef<HTMLElement>>('option');

  private readonly residentResults = toSignal(
    toObservable(this.query).pipe(
      debounceTime(200),
      distinctUntilChanged(),
      switchMap((q) => {
        const trimmed = q.trim();
        if (trimmed.length < 2 || !this.canSearchResidents()) return of([]);
        return this.residents.list({ q: trimmed, limit: 5 }).pipe(
          map((result) => result.data),
          // An error would end the search and break the list; pages and actions still work without tenants.
          catchError(() => of([])),
        );
      }),
    ),
    { initialValue: [] },
  );

  readonly items = computed<PaletteItem[]>(() => {
    const q = this.query().trim();
    const commands = q
      ? this.fuse().search(q).map((hit) => hit.item)
      : this.commands().filter((command) => !command.searchOnly);
    const showKeys = this.letterShortcuts.enabled();

    const commandItems: PaletteItem[] = commands.map((command) => ({
      id: command.id,
      label: command.label,
      hint: command.hint,
      icon: command.icon,
      group: command.group,
      keys: showKeys ? command.keys : undefined,
      run: () => this.run(command),
    }));

    const residentItems: PaletteItem[] = this.residentResults().map((resident) => ({
      id: `resident-${resident.id}`,
      label: `${resident.firstName} ${resident.lastName}`,
      hint: resident.contactNo,
      icon: null,
      photoUrl: resident.photoUrl,
      group: 'Tenants',
      run: () => void this.router.navigate(['/residents', resident.id]),
    }));

    // The API also finds tenants a typo away. They come after a page or action that has the words as typed.
    const hasTenant = this.residentResults().some((resident) =>
      hasEveryWord(`${resident.firstName} ${resident.lastName} ${resident.email ?? ''} ${resident.contactNo}`, q),
    );
    const hasCommand = commands.some((command) => hasEveryWord(`${command.label} ${command.keywords}`, q));
    return hasCommand && !hasTenant ? [...commandItems, ...residentItems] : [...residentItems, ...commandItems];
  });

  showGroupHeader(index: number): boolean {
    const items = this.items();
    return index === 0 || items[index].group !== items[index - 1].group;
  }

  constructor() {
    injectCommandHotkeys({
      commands: this.commands,
      run: (command) => this.run(command),
      togglePalette: () => this.palette.toggle(),
    });

    effect(() => {
      if (!this.isOpen()) return;
      this.query.set('');
      this.activeIndex.set(0);
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        this.searchInput()?.nativeElement.focus();
      }
    });

    effect(() => {
      const count = this.items().length;
      if (this.activeIndex() >= count) this.activeIndex.set(Math.max(0, count - 1));
    });
  }

  close(): void {
    this.palette.hide();
  }

  onOpenAnimationEnd(event: AnimationEvent): void {
    if (event.animationName !== 'pop-in') return;
    this.searchInput()?.nativeElement.focus();
  }

  onInput(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
    this.activeIndex.set(0);
    const list = this.resultList()?.nativeElement;
    if (list) list.scrollTop = 0;
  }

  onKeydown(event: KeyboardEvent): void {
    const items = this.items();
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        this.moveTo(Math.min(this.activeIndex() + 1, Math.max(items.length - 1, 0)));
        break;
      case 'ArrowUp':
        event.preventDefault();
        this.moveTo(Math.max(this.activeIndex() - 1, 0));
        break;
      case 'Enter': {
        event.preventDefault();
        const item = items[this.activeIndex()];
        if (item) this.execute(item);
        break;
      }
      case 'Escape':
        event.preventDefault();
        this.close();
        break;
    }
  }

  /** Scrolling the list under a resting pointer also fires mouse events; only real movement picks a row. */
  onPointerMove(event: MouseEvent, index: number): void {
    if (event.movementX === 0 && event.movementY === 0) return;
    this.activeIndex.set(index);
  }

  execute(item: PaletteItem): void {
    this.close();
    item.run();
  }

  /** Focus stays in the search input, so the browser won't scroll to the picked row by itself. */
  private moveTo(index: number): void {
    this.activeIndex.set(index);
    this.options()[index]?.nativeElement.scrollIntoView({ block: 'nearest' });
  }

  private run(command: Command): void {
    if (command.href !== undefined) {
      this.document.defaultView?.open(command.href, '_blank', 'noopener');
      return;
    }
    void this.router.navigate([command.route], { queryParams: command.queryParams });
  }
}
