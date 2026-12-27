import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';
import { of } from 'rxjs';
import { vi } from 'vitest';

import { AuthService } from '../../../../core/auth/auth.service';
import type { ParkingTerminalResponse } from '../../../../core/models/parking-terminal.types';
import { ConfirmService } from '../../../../shared/ui/confirm/confirm.service';
import { PropertiesService } from '../../../properties/services/properties.service';
import { ParkingTerminalsService } from '../../services/parking-terminals.service';
import { ParkingTerminalSettings } from './parking-terminal-settings';

const terminal = (overrides: Partial<ParkingTerminalResponse>): ParkingTerminalResponse => ({
  id: 'basement',
  name: 'Basement',
  isActive: true,
  propertyId: 'brickstone',
  propertyName: 'Brickstone',
  propertyIsArchived: false,
  hasHistory: true,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  ...overrides,
});

const USED = terminal({});
const EMPTY = terminal({ id: 'roof', name: 'Roof', propertyId: 'sunrise', propertyName: 'Sunrise', hasHistory: false });

describe('ParkingTerminalSettings', () => {
  let fixture: ComponentFixture<ParkingTerminalSettings>;
  const api = { list: vi.fn(), update: vi.fn(), delete: vi.fn() };
  const confirm = { danger: vi.fn() };

  async function render(terminals: ParkingTerminalResponse[], canManage = true): Promise<HTMLElement> {
    api.list.mockReturnValue(of(terminals));
    await TestBed.configureTestingModule({
      imports: [ParkingTerminalSettings],
      providers: [
        provideRouter([]),
        MessageService,
        { provide: ConfirmService, useValue: confirm },
        { provide: ParkingTerminalsService, useValue: api },
        {
          provide: PropertiesService,
          useValue: {
            list: () =>
              of({
                data: [
                  { id: 'brickstone', name: 'Brickstone' },
                  { id: 'sunrise', name: 'Sunrise' },
                ],
              }),
          },
        },
        { provide: AuthService, useValue: { can: () => canManage } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(ParkingTerminalSettings);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  const button = (element: HTMLElement, label: string) =>
    element.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!;
  const note = (element: HTMLElement) => element.querySelector('#terminal-delete-note');

  afterEach(() => vi.resetAllMocks());

  it('disables Delete on a terminal with history and says to disable it instead', async () => {
    const element = await render([USED, EMPTY]);
    const deleteUsed = button(element, 'Delete Basement');

    expect(deleteUsed.disabled).toBe(true);
    expect(deleteUsed.getAttribute('aria-describedby')).toBe('terminal-delete-note');
    expect(note(element)?.textContent).toContain('Disable them instead.');
    expect(button(element, 'Disable Basement').disabled).toBe(false);

    deleteUsed.click();
    expect(confirm.danger).not.toHaveBeenCalled();
  });

  it('deletes an empty terminal once confirmed', async () => {
    const element = await render([USED, EMPTY]);
    api.delete.mockReturnValue(of(EMPTY));
    confirm.danger.mockImplementation(({ onAccept }: { onAccept: () => void }) => onAccept());
    const deleteEmpty = button(element, 'Delete Roof');

    expect(deleteEmpty.disabled).toBe(false);
    expect(deleteEmpty.hasAttribute('aria-describedby')).toBe(false);
    deleteEmpty.click();
    fixture.detectChanges();

    expect(api.delete).toHaveBeenCalledWith('roof');
    expect(button(element, 'Delete Roof')).toBeNull();
  });

  it('keeps Delete disabled after a terminal with history is disabled', async () => {
    const element = await render([USED]);
    api.update.mockReturnValue(of({ ...USED, isActive: false }));

    button(element, 'Disable Basement').click();
    fixture.detectChanges();

    expect(button(element, 'Enable Basement')).not.toBeNull();
    expect(button(element, 'Delete Basement').disabled).toBe(true);
  });

  it('shows the note only while a listed terminal has history', async () => {
    const element = await render([USED, EMPTY]);

    fixture.componentInstance.filterControl.setValue('sunrise');
    fixture.detectChanges();

    expect(button(element, 'Delete Roof').disabled).toBe(false);
    expect(note(element)).toBeNull();
  });

  it('shows no Delete and no note to staff who cannot manage terminals', async () => {
    const element = await render([USED], false);

    expect(button(element, 'Delete Basement')).toBeNull();
    expect(note(element)).toBeNull();
  });

  it('leaves Delete enabled when an older API does not report history', async () => {
    const fromOlderApi = terminal({});
    delete fromOlderApi.hasHistory;
    const element = await render([fromOlderApi]);

    expect(button(element, 'Delete Basement').disabled).toBe(false);
    expect(note(element)).toBeNull();
  });
});
