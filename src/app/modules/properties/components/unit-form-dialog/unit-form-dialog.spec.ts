import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { vi } from 'vitest';

import { ConfirmService } from '../../../../shared/ui/confirm/confirm.service';
import { UnitsService } from '../../services/units.service';
import { UnitFormDialog, type UnitFormTarget } from './unit-form-dialog';

describe('UnitFormDialog unit number', () => {
  let fixture: ComponentFixture<UnitFormDialog>;
  const api = { create: vi.fn(), update: vi.fn() };
  const unit: UnitFormTarget = {
    id: 'unit-1',
    unitNo: 'QA-101',
    monthlyRent: null,
    notes: null,
    pricingBasis: 'FIXED',
    floorAreaSqm: null,
    ratePerSqmOverride: null,
  };

  beforeEach(async () => {
    api.create.mockReturnValue(of({ id: 'unit-1' }));
    api.update.mockReturnValue(of({ id: 'unit-1' }));
    await TestBed.configureTestingModule({
      imports: [UnitFormDialog],
      providers: [
        { provide: UnitsService, useValue: api },
        { provide: ConfirmService, useValue: { danger: vi.fn() } },
      ],
    }).compileComponents();
  });

  afterEach(() => {
    fixture.destroy();
    vi.clearAllMocks();
  });

  async function open(target: UnitFormTarget | null = null): Promise<void> {
    fixture = TestBed.createComponent(UnitFormDialog);
    fixture.componentRef.setInput('visible', true);
    fixture.componentRef.setInput('floorId', 'floor-1');
    fixture.componentRef.setInput('unit', target);
    fixture.detectChanges();
    await fixture.whenStable();
  }

  async function typeUnitNo(value: string): Promise<void> {
    const input = document.querySelector<HTMLInputElement>('#unit-no')!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('blur'));
    await fixture.whenStable();
  }

  function button(label: string): HTMLButtonElement {
    return [...document.querySelectorAll('button')].find((candidate) => candidate.textContent?.trim() === label)!;
  }

  const unitNoError = () => document.querySelector('#unit-no-error')?.textContent?.trim();

  it.each([
    ['empty', ''],
    ['only spaces', '   '],
    ['more spaces than the length limit', ' '.repeat(25)],
  ])('asks for a unit number that is %s, and adds nothing', async (_case, value) => {
    await open();
    await typeUnitNo(value);

    expect(unitNoError()).toBe('Unit number is required.');
    expect(button('Add unit').disabled).toBe(true);
    expect(button('Save & add another').disabled).toBe(true);

    fixture.componentInstance.onSubmit();
    fixture.componentInstance.onSubmit(true);
    expect(api.create).not.toHaveBeenCalled();
  });

  it('asks for it again when an edit leaves only spaces, and saves nothing', async () => {
    await open(unit);
    await typeUnitNo('   ');

    expect(unitNoError()).toBe('Unit number is required.');
    expect(button('Save changes').disabled).toBe(true);

    fixture.componentInstance.onSubmit();
    expect(api.update).not.toHaveBeenCalled();
  });

  it('adds a unit with a real number, trimmed', async () => {
    await open();
    await typeUnitNo(' QA-101 ');

    expect(unitNoError()).toBeUndefined();
    button('Save & add another').click();
    expect(api.create).toHaveBeenCalledWith('floor-1', { unitNo: 'QA-101', pricingBasis: 'FIXED' });
  });

  it('saves an edited number', async () => {
    await open(unit);
    await typeUnitNo('QA-102');

    button('Save changes').click();
    await fixture.whenStable();
    expect(api.update).toHaveBeenCalledWith('unit-1', { unitNo: 'QA-102', pricingBasis: 'FIXED' });
  });
});
