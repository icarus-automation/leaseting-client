import { ComponentFixture, TestBed } from '@angular/core/testing';

import type { PageMeta } from '../../../core/models/api.types';
import { Pagination } from './pagination';

describe('Pagination', () => {
  let fixture: ComponentFixture<Pagination>;
  let asked: number[];

  beforeEach(() => {
    fixture = TestBed.createComponent(Pagination);
    asked = [];
    fixture.componentInstance.pageChange.subscribe((page) => asked.push(page));
  });

  afterEach(() => fixture.destroy());

  /** 20 rows a page unless said otherwise. */
  async function show(page: number, total: number, limit = 20): Promise<void> {
    const meta: PageMeta = { page, total, limit, lastPage: Math.max(1, Math.ceil(total / limit)) };
    fixture.componentRef.setInput('meta', meta);
    // A page past the end would make Paginator emit from a microtask, so let those run.
    await fixture.whenStable();
    await Promise.resolve();
    fixture.detectChanges();
  }

  function text(selector: string): string {
    return fixture.nativeElement.querySelector(selector)!.textContent!.trim();
  }

  function button(label: 'Prev' | 'Next'): HTMLButtonElement {
    const buttons: HTMLButtonElement[] = [...fixture.nativeElement.querySelectorAll('button')];
    return buttons.find((candidate) => candidate.textContent?.trim() === label)!;
  }

  async function press(label: 'Prev' | 'Next'): Promise<void> {
    button(label).click();
    await fixture.whenStable();
  }

  function shown(): [string, string, boolean, boolean] {
    return [text('nav > p'), text('.p-paginator-current'), !button('Prev').disabled, !button('Next').disabled];
  }

  it.each([
    ['nothing is loaded', null],
    ['there are no rows', { page: 1, total: 0, limit: 20, lastPage: 1 }],
  ])('renders nothing while %s', async (_case, meta) => {
    fixture.componentRef.setInput('meta', meta);
    await fixture.whenStable();

    expect(fixture.nativeElement.querySelector('nav')).toBeNull();
  });

  it('is a navigation landmark with only Prev and Next', async () => {
    await show(2, 57);

    expect(fixture.nativeElement.querySelector('nav').getAttribute('aria-label')).toBe('Pagination');
    const buttons: HTMLButtonElement[] = [...fixture.nativeElement.querySelectorAll('button')];
    expect(buttons.map((b) => [b.type, b.textContent!.trim(), b.getAttribute('aria-label')])).toEqual([
      ['button', 'Prev', 'Previous Page'],
      ['button', 'Next', 'Next Page'],
    ]);
  });

  it.each([
    [1, 57, '1-20 of 57', 'Page 1 of 3', false, true],
    [2, 57, '21-40 of 57', 'Page 2 of 3', true, true],
    [3, 57, '41-57 of 57', 'Page 3 of 3', true, false],
    [1, 20, '1-20 of 20', 'Page 1 of 1', false, false],
    [2, 21, '21-21 of 21', 'Page 2 of 2', true, false],
  ])('shows page %i of %i rows', async (page, total, range, report, prev, next) => {
    await show(page, total);

    expect(shown()).toEqual([range, report, prev, next]);
    expect(asked).toEqual([]);
  });

  it('asks for the 1-based page either side of the one shown', async () => {
    await show(1, 57);
    await press('Next');
    expect(asked).toEqual([2]);

    await show(2, 57);
    await press('Next');
    await press('Prev');
    expect(asked).toEqual([2, 3, 1]);

    await show(3, 57);
    await press('Prev');
    expect(asked).toEqual([2, 3, 1, 2]);
  });

  it('stays on the shown page until meta moves, as when a page fails to load', async () => {
    await show(2, 100);

    await press('Next');
    await press('Next');
    await press('Prev');

    expect(asked).toEqual([3, 3, 1]);
    expect(shown()).toEqual(['21-40 of 100', 'Page 2 of 5', true, true]);
  });

  it('follows meta back and forth, including a return to an earlier page', async () => {
    await show(1, 57);
    await press('Next');
    await show(2, 57);
    await show(1, 57);

    expect(shown()).toEqual(['1-20 of 57', 'Page 1 of 3', false, true]);
    await press('Next');
    expect(asked).toEqual([2, 2]);
  });

  it('waits to be asked when the shown page has fallen past the end', async () => {
    await show(3, 41);
    await show(3, 40);

    expect(asked).toEqual([]);
    expect([button('Prev').disabled, button('Next').disabled]).toEqual([false, true]);

    await press('Prev');
    expect(asked).toEqual([2]);
  });
});
