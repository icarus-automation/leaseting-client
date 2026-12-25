import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';

import { AuthService } from '../../core/auth/auth.service';
import type { Permission } from '../../core/auth/permissions';
import { LetterShortcutsService } from '../../core/shortcuts/letter-shortcuts.service';
import { ResidentsService } from '../../modules/residents/services/residents.service';
import { CommandPalette } from './command-palette';
import { CommandPaletteService } from './command-palette.service';

@Component({ template: '' })
class BlankPage {}

describe('CommandPalette', () => {
  const scrolledTo: string[] = [];
  const originalScrollIntoView = Element.prototype.scrollIntoView;
  const originalMatchMedia = window.matchMedia;
  const residents = { list: vi.fn() };
  /** null holds every code, like an owner. */
  let held: readonly Permission[] | null;
  let fixture: ComponentFixture<CommandPalette>;

  beforeEach(async () => {
    held = null;
    residents.list.mockReset().mockReturnValue(of({ data: [] }));
    localStorage.clear();
    scrolledTo.length = 0;
    // jsdom has neither of these.
    Element.prototype.scrollIntoView = function scrollIntoView(this: Element): void {
      scrolledTo.push(this.id);
    };
    window.matchMedia = vi.fn().mockReturnValue({ matches: true, addListener: vi.fn(), removeListener: vi.fn() });

    await TestBed.configureTestingModule({
      imports: [CommandPalette],
      providers: [
        provideRouter([{ path: '**', component: BlankPage }]),
        {
          provide: AuthService,
          useValue: {
            can: (code: Permission) => held?.includes(code) ?? true,
            canAll: (codes: readonly Permission[]) => codes.every((code) => held?.includes(code) ?? true),
            canAny: (codes: readonly Permission[]) =>
              codes.length === 0 || codes.some((code) => held?.includes(code) ?? true),
            hasEveryProperty: () => true,
          },
        },
        { provide: ResidentsService, useValue: residents },
      ],
    }).compileComponents();

    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    await open();
  });

  /** A session holding `held`, with the palette open. */
  async function open(): Promise<void> {
    fixture?.destroy();
    fixture = TestBed.createComponent(CommandPalette);
    TestBed.inject(CommandPaletteService).show();
    await fixture.whenStable();
  }

  afterEach(() => {
    fixture.destroy();
    Element.prototype.scrollIntoView = originalScrollIntoView;
    window.matchMedia = originalMatchMedia;
  });

  const root = () => fixture.nativeElement as HTMLElement;
  const searchInput = () => root().querySelector<HTMLInputElement>('input')!;
  const options = () => Array.from(root().querySelectorAll<HTMLElement>('[role="option"]'));
  const activeId = () => root().querySelector('[aria-selected="true"]')?.id;

  async function press(key: string): Promise<void> {
    searchInput().dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    await fixture.whenStable();
  }

  async function movePointerOver(index: number, movementY: number): Promise<void> {
    const event = new MouseEvent('mousemove', { bubbles: true });
    Object.defineProperties(event, { movementX: { value: 0 }, movementY: { value: movementY } });
    options()[index].dispatchEvent(event);
    await fixture.whenStable();
  }

  const row = (label: string) => options().find((option) => option.textContent?.includes(label));

  async function search(query: string): Promise<void> {
    searchInput().value = query;
    searchInput().dispatchEvent(new Event('input'));
    await fixture.whenStable();
  }

  it('opens on the create actions, then the sidebar pages, keeping reports and settings for search', async () => {
    const labels = options().map((option) => option.querySelector('.truncate')?.textContent);

    expect(labels.slice(0, 5)).toEqual(['New property', 'Onboard tenant', 'New bill', 'View unpaid bills', 'Dashboard']);
    expect(labels).toContain('Statements');
    expect(labels).not.toContain('Deposits Held');
    expect(labels).not.toContain('Late fees');

    await search('deposits held');
    expect(row('Deposits Held')).toBeDefined();
    await search('late fees');
    expect(row('Late fees')).toBeDefined();
  });

  it('still finds pages, and closes on Escape, after a tenant search fails', async () => {
    residents.list.mockReturnValue(throwError(() => new Error('down')));
    await search('bills');
    await vi.waitFor(() => expect(residents.list).toHaveBeenCalled());
    await fixture.whenStable();
    expect(row('New bill')).toBeDefined();

    residents.list.mockReturnValue(of({ data: [{ id: 'r1', firstName: 'Bill', lastName: 'Santos', contactNo: '0917' }] }));
    await search('bill');
    await vi.waitFor(() => expect(row('Bill Santos')).toBeDefined());
    expect(row('Bill Santos')?.querySelector('app-avatar')?.textContent?.trim()).toBe('B');
    expect(row('New bill')?.querySelector('app-avatar')).toBeNull();

    await press('Escape');
    expect(root().querySelector('[role="dialog"]')).toBeNull();
  });

  it('lists a misspelled tenant first, unless a page has the words as typed', async () => {
    residents.list.mockReturnValue(of({ data: [{ id: 'r1', firstName: 'Billy', lastName: 'Pasiliao', contactNo: '0917' }] }));

    await search('pasilao');
    await vi.waitFor(() => expect(row('Billy Pasiliao')).toBeDefined());
    expect(residents.list).toHaveBeenCalledWith({ q: 'pasilao', limit: 5 });
    expect(options()[0].textContent).toContain('Billy Pasiliao');

    await search('bills');
    await vi.waitFor(() => expect(residents.list).toHaveBeenCalledWith({ q: 'bills', limit: 5 }));
    await fixture.whenStable();
    expect(row('Billy Pasiliao')).toBeDefined();
    expect(options()[0].textContent).toContain('ill');
    expect(options()[0].textContent).not.toContain('Billy');
  });

  it('scrolls to the highlighted row as the arrow keys move it', async () => {
    await press('ArrowDown');
    await press('ArrowDown');
    await press('ArrowUp');

    expect(scrolledTo).toEqual(['palette-item-1', 'palette-item-2', 'palette-item-1']);
    expect(activeId()).toBe('palette-item-1');
    expect(searchInput().getAttribute('aria-activedescendant')).toBe('palette-item-1');
  });

  it('keeps the highlight when the list scrolls under a resting pointer', async () => {
    await press('ArrowDown');
    await movePointerOver(5, 0);

    expect(activeId()).toBe('palette-item-1');
  });

  it('highlights the row the pointer moves to, without scrolling', async () => {
    await movePointerOver(5, 3);

    expect(activeId()).toBe('palette-item-5');
    expect(scrolledTo).toEqual([]);
  });

  it('goes back to the top of the list when the search changes', async () => {
    const list = root().querySelector<HTMLElement>('#palette-results')!;
    await press('ArrowDown');
    list.scrollTop = 200;

    await search('bills');

    expect(list.scrollTop).toBe(0);
    expect(activeId()).toBe('palette-item-0');
  });

  describe('keyboard shortcuts', () => {
    const navigate = () => vi.mocked(TestBed.inject(Router).navigate);
    const isOpen = () => TestBed.inject(CommandPaletteService).isOpen();

    beforeEach(async () => {
      TestBed.inject(CommandPaletteService).hide();
      await fixture.whenStable();
    });

    async function type(keys: string, target: Element = document.body, modifiers: KeyboardEventInit = {}): Promise<void> {
      for (const key of keys) {
        const init = { key, code: `Key${key.toUpperCase()}`, bubbles: true, cancelable: true, ...modifiers };
        target.dispatchEvent(new KeyboardEvent('keydown', init));
        target.dispatchEvent(new KeyboardEvent('keyup', init));
      }
      await fixture.whenStable();
    }

    function addToPage(html: string): HTMLElement {
      const holder = document.createElement('div');
      holder.innerHTML = html;
      document.body.append(holder);
      onTestFinished(() => holder.remove());
      return holder;
    }

    it.each([
      ['np', '/properties'],
      ['nt', '/residents'],
      ['nb', '/bills'],
    ])('%s opens the create form at %s', async (keys, route) => {
      await type(keys);

      expect(navigate()).toHaveBeenCalledExactlyOnceWith([route], { queryParams: { create: '1' } });
    });

    it('does nothing while someone is typing', async () => {
      const field = addToPage('<input type="text" />').querySelector('input')!;
      field.focus();
      await type('np', field);

      expect(navigate()).not.toHaveBeenCalled();
    });

    it.each(['<div role="dialog" aria-modal="true"></div>', '<div class="p-drawer-mask p-overlay-mask"></div>'])(
      'does nothing over %s',
      async (overlay) => {
        addToPage(overlay);
        await type('np');

        expect(navigate()).not.toHaveBeenCalled();
      },
    );

    it('runs only what the role can create', async () => {
      held = ['bills:manage'];
      await open();
      TestBed.inject(CommandPaletteService).hide();
      await type('np');
      expect(navigate()).not.toHaveBeenCalled();

      await type('nb');
      expect(navigate()).toHaveBeenCalledTimes(1);
    });

    it('stops with letter shortcuts off, and hides the letters, while Ctrl+K still opens the palette', async () => {
      TestBed.inject(CommandPaletteService).show();
      await fixture.whenStable();
      expect(row('New property')?.textContent).toContain('press N then P');
      TestBed.inject(CommandPaletteService).hide();

      TestBed.inject(LetterShortcutsService).setEnabled(false);
      await fixture.whenStable();
      await type('np');
      expect(navigate()).not.toHaveBeenCalled();

      await type('k', document.body, { ctrlKey: true });
      expect(isOpen()).toBe(true);
      expect(row('New property')?.textContent).not.toContain('press N then P');
      expect(row('New property')?.textContent).toContain('Create');
    });

    it('opens and closes the palette with Ctrl+K from a text field', async () => {
      const field = addToPage('<input type="text" />').querySelector('input')!;
      await type('k', field, { ctrlKey: true });
      expect(isOpen()).toBe(true);

      await type('k', searchInput(), { ctrlKey: true });
      expect(isOpen()).toBe(false);
    });
  });
});
