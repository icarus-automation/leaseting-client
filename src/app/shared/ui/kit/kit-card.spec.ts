import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, input, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { AuthService } from '../../../core/auth/auth.service';
import { API_BASE_URL } from '../../../core/config/api';
import type { KitEvent } from '../../../core/kit/kit.model';
import { KitCard } from './kit-card';
import { KitMascot } from './kit-mascot/kit-mascot';

@Component({ selector: 'app-kit-mascot', template: '' })
class MascotStub {
  readonly mood = input();
  readonly intro = input();
  readonly interactive = input();
  readonly idleDance = input();
  readonly priority = input();
}

function events(count: number): KitEvent[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `event-${index}`,
    type: 'RENT_OVERDUE',
    severity: 'URGENT',
    message: `Rent ${index} is overdue`,
    flavor: null,
  })) as unknown as KitEvent[];
}

describe('KitCard waiting list', () => {
  let fixture: ComponentFixture<KitCard>;
  let root: HTMLElement;

  async function show(count: number): Promise<void> {
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(`${API_BASE_URL}/kit/events`).flush(events(count));
    http.expectOne(`${API_BASE_URL}/kit/events/set-aside`).flush([]);
    await fixture.whenStable();
  }
  const chips = () => [...root.querySelectorAll('a.rounded-full')].map((chip) => chip.textContent?.trim());
  const more = () => root.querySelector<HTMLButtonElement>('button[aria-expanded]');

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [KitCard],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { can: () => true, currentUser: signal({ name: 'Ana Cruz' }) } },
      ],
    })
      .overrideComponent(KitCard, { remove: { imports: [KitMascot] }, add: { imports: [MascotStub] } })
      .compileComponents();
    fixture = TestBed.createComponent(KitCard);
    root = fixture.nativeElement;
    await fixture.whenStable();
  });

  afterEach(() => fixture.destroy());

  it('shows three waiting events, and the rest on request', async () => {
    await show(50);
    expect(chips()).toEqual(['Rent 1 is overdue', 'Rent 2 is overdue', 'Rent 3 is overdue']);
    // The class decides: a row of chips on a wide screen, the button alone on a phone.
    expect(more()?.querySelector('.max-sm\\:hidden')?.textContent).toBe('+46 more');
    expect(more()?.querySelector('.sm\\:hidden')?.textContent).toBe('Show 49');
    expect(more()?.getAttribute('aria-expanded')).toBe('false');

    more()!.click();
    await fixture.whenStable();
    expect(chips()).toHaveLength(49);
    expect(more()?.textContent?.trim()).toBe('Show fewer');
    expect(more()?.getAttribute('aria-expanded')).toBe('true');
  });

  it('needs the button only on a phone when three or fewer wait', async () => {
    await show(4);
    expect(chips()).toHaveLength(3);
    expect(more()?.classList).toContain('sm:hidden');
  });
});
