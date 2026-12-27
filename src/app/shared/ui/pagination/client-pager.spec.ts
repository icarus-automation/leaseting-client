import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { clientPager } from './client-pager';
import { Pagination } from './pagination';

@Component({
  imports: [Pagination],
  template: `
    <ul #list>
      @for (row of pager.rows(); track row) {
        <li>{{ row }}</li>
      }
    </ul>
    <app-pagination noun="tenants" [meta]="pager.meta()" (pageChange)="pager.open($event, list)" />
  `,
})
class Host {
  readonly all = signal(Array.from({ length: 12 }, (_, index) => index + 1));
  readonly pager = clientPager(this.all, 5);
}

describe('clientPager', () => {
  let fixture: ComponentFixture<Host>;
  let host: Host;

  const drawn = () => [...fixture.nativeElement.querySelectorAll('li')].map((row: HTMLElement) => Number(row.textContent));
  const label = () => fixture.nativeElement.querySelector('nav p')?.textContent.trim();

  beforeEach(async () => {
    fixture = TestBed.createComponent(Host);
    host = fixture.componentInstance;
    await fixture.whenStable();
  });

  afterEach(() => fixture.destroy());

  it('draws one page, and the next one scrolled back to its top', async () => {
    expect(drawn()).toEqual([1, 2, 3, 4, 5]);
    expect(label()).toBe('1-5 of 12 tenants');

    const scrolled = vi.fn();
    fixture.nativeElement.querySelector('ul').scrollIntoView = scrolled;
    const next = [...fixture.nativeElement.querySelectorAll('button')].find((button) => button.textContent.trim() === 'Next');
    next.click();
    await fixture.whenStable();
    expect(drawn()).toEqual([6, 7, 8, 9, 10]);
    expect(scrolled).toHaveBeenCalledOnce();
  });

  it('reaches every row across its pages', () => {
    const seen = [1, 2, 3].flatMap((page) => {
      host.pager.open(page);
      return host.pager.rows();
    });
    expect(seen).toEqual(host.all());
  });

  it('keeps the page after a reload, falls back when there are fewer pages, and resets for a filter', () => {
    host.pager.open(3);
    host.all.update((rows) => [...rows]);
    expect(host.pager.rows()).toEqual([11, 12]);

    host.all.set([1, 2, 3, 4, 5, 6]);
    expect(host.pager.rows()).toEqual([6]);

    host.pager.reset();
    expect(host.pager.rows()).toEqual([1, 2, 3, 4, 5]);
  });

  it('shows no pager when everything fits', async () => {
    host.all.set([1, 2, 3, 4, 5]);
    await fixture.whenStable();
    expect(drawn()).toHaveLength(5);
    expect(fixture.nativeElement.querySelector('nav')).toBeNull();
  });

  it('has every row on the page by the time the browser prints', () => {
    window.dispatchEvent(new Event('beforeprint'));
    expect(drawn()).toEqual(host.all());

    window.dispatchEvent(new Event('afterprint'));
    expect(drawn()).toEqual([1, 2, 3, 4, 5]);
  });
});
