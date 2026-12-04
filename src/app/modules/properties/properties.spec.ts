import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { of } from 'rxjs';
import { vi } from 'vitest';

import { AuthService } from '../../core/auth/auth.service';
import type { PropertyListItem } from '../../core/models/property.types';
import { ConfirmService } from '../../shared/ui/confirm/confirm.service';
import { Properties } from './properties';
import { PropertiesService } from './services/properties.service';

const MABINI = {
  id: 'prop-1',
  name: 'Mabini Residences',
  type: { id: 'type-1', name: 'Building' },
  addressLine: '1 Mabini St.',
  city: 'Manila',
  imageUrl: null,
  mode: 'RENTAL',
  unitSummary: { total: 0, settled: 0, overdue: 0, vacant: 0 },
} as unknown as PropertyListItem;

const page = (data: PropertyListItem[]) => ({ data, meta: { total: data.length, page: 1, limit: 12, lastPage: 1 } });

describe('Properties', () => {
  let component: Properties;
  let fixture: ComponentFixture<Properties>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Properties],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        MessageService,
        ConfirmationService,
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(Properties);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});

describe('Properties archived view', () => {
  let fixture: ComponentFixture<Properties>;
  const api = { list: vi.fn(), restore: vi.fn(), archive: vi.fn() };
  const confirm = { danger: vi.fn(), proceed: vi.fn() };

  beforeEach(async () => {
    api.list.mockReturnValue(of(page([])));
    await TestBed.configureTestingModule({
      imports: [Properties],
      providers: [
        provideRouter([]),
        MessageService,
        { provide: ConfirmService, useValue: confirm },
        { provide: PropertiesService, useValue: api },
        { provide: AuthService, useValue: { can: () => true, hasEveryProperty: () => true } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(Properties);
    fixture.detectChanges();
  });

  afterEach(() => vi.clearAllMocks());

  it('lists archived properties that do not open, each with Restore', () => {
    api.list.mockReturnValue(of(page([MABINI])));
    fixture.componentInstance.setView('archived');
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;

    expect(api.list).toHaveBeenLastCalledWith(1, undefined, 'archived');
    expect(element.querySelector('a[href="/properties/prop-1"]')).toBeNull();
    expect(element.querySelector('[aria-label="Archive Mabini Residences"]')).toBeNull();
    expect(element.textContent).not.toContain('New property');

    api.restore.mockReturnValue(of({ id: 'prop-1' }));
    confirm.proceed.mockImplementation(({ onAccept }: { onAccept: () => void }) => onAccept());
    element.querySelector<HTMLButtonElement>('[aria-label="Restore Mabini Residences"]')!.click();

    expect(api.restore).toHaveBeenCalledWith('prop-1');
  });

  it('asks for current properties by default', () => {
    expect(api.list).toHaveBeenCalledWith(1, undefined, 'active');
  });
});
