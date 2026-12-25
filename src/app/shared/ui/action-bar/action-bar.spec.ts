import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { ActionBar } from './action-bar';

@Component({
  imports: [ActionBar],
  template: `
    <app-action-bar class="justify-between"><button type="button">Save</button></app-action-bar>
    <app-action-bar within="card"><button type="button">Next</button></app-action-bar>
  `,
})
class Host {}

describe('ActionBar', () => {
  it('pins the actions over the end padding of the page, on a surface of its own', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const [page, card] = fixture.nativeElement.querySelectorAll('app-action-bar') as NodeListOf<HTMLElement>;

    for (const bar of [page, card]) {
      expect([...bar.classList]).toEqual(
        expect.arrayContaining(['sticky', 'bottom-[calc(-1*var(--page-end,0px))]', 'border-t', 'bg-background']),
      );
    }
    expect(page.textContent).toContain('Save');
    expect([...page.classList]).toEqual(expect.arrayContaining(['justify-between', '-mb-[var(--page-end,0px)]']));
    expect([...card.classList]).toEqual(expect.arrayContaining(['-mx-5', '-mb-5']));
  });
});
