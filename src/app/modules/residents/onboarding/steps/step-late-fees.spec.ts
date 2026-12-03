import { ComponentFixture, TestBed } from '@angular/core/testing';

import type { LateFeePolicy } from '../../../../core/models/lease.types';
import type { LateFeesStepData, OnboardingDetail, SavedLateFeesStep } from '../../../../core/models/onboarding.types';
import { LATE_FEE_LEGAL_COPY } from '../../../../shared/utils/late-fee.util';
import { StepLateFees } from './step-late-fees';

const ORG_DEFAULT: LateFeePolicy = { source: 'ORG_DEFAULT', graceDays: 5, fee: { kind: 'FIXED', amount: '500.00' } };

function onboarding(lateFeeDefault: LateFeePolicy | null, saved?: SavedLateFeesStep): OnboardingDetail {
  const at = '2026-12-03T00:00:00.000Z';
  return {
    id: 'ob-1',
    status: 'IN_PROGRESS',
    currentStepKey: 'late-fees',
    completedSteps: ['overview', 'resident', 'consent', 'requirements', 'lease-terms', 'deposit'],
    totalSteps: 10,
    privacy: {
      notice: { id: 'notice-2', version: 2, publishedAt: '2026-11-03T03:00:00.000Z', publicUrl: 'http://localhost:4200/privacy/org' },
      consent: null,
    },
    resident: { id: 'resident-1', firstName: 'Bianca', lastName: 'Reyes' },
    unit: { id: 'unit-1', unitNo: '102', property: { id: 'prop-1', name: 'Brickstone' } },
    leaseId: null,
    createdAt: at,
    updatedAt: at,
    lateFeeDefault,
    stepsState: saved ? { 'late-fees': { completedAt: at, data: { ...saved } } } : {},
  };
}

describe('StepLateFees', () => {
  let fixture: ComponentFixture<StepLateFees>;
  let component: StepLateFees;
  let emitted: LateFeesStepData[];

  async function render(lateFeeDefault: LateFeePolicy | null, saved?: SavedLateFeesStep): Promise<void> {
    fixture = TestBed.createComponent(StepLateFees);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('detail', onboarding(lateFeeDefault, saved));
    emitted = [];
    component.next.subscribe((data) => emitted.push(data));
    fixture.detectChanges();
    await fixture.whenStable();
  }

  async function turnOn(): Promise<void> {
    component.setEnabled(true);
    fixture.detectChanges();
    await fixture.whenStable();
  }

  const text = (): string => (fixture.nativeElement as HTMLElement).textContent ?? '';

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [StepLateFees] }).compileComponents();
  });

  afterEach(() => fixture.destroy());

  it('starts off, and moves on with late fees off', async () => {
    await render(ORG_DEFAULT);

    expect(component.enabled()).toBe(false);
    expect(text()).not.toContain(LATE_FEE_LEGAL_COPY);
    component.submit();

    expect(emitted).toEqual([{ enabled: false }]);
  });

  it('offers the default and the legal confirmation once turned on', async () => {
    await render(ORG_DEFAULT);
    await turnOn();

    expect(text()).toContain('₱500.00 after 5 days · Organization default');
    expect(text()).toContain(LATE_FEE_LEGAL_COPY);
  });

  it('moves on only once the confirmation is checked', async () => {
    await render(ORG_DEFAULT);
    await turnOn();

    component.submit();
    expect(emitted).toEqual([]);
    expect(component.errorMessage()).toBe('Check the confirmation to turn on late fees.');

    component.form.controls.confirmLegal.setValue(true);
    component.submit();
    expect(emitted).toEqual([{ enabled: true, policy: 'DEFAULT', confirmLegal: true }]);
  });

  it('asks for a custom policy when the property has no default', async () => {
    await render(null);
    await turnOn();

    expect(component.form.controls.policy.value).toBe('CUSTOM');
    expect(text()).toContain('No default yet.');
    component.form.controls.confirmLegal.setValue(true);
    component.submit();
    expect(component.errorMessage()).toBe('Set a grace period and a late fee above zero.');

    component.form.controls.amount.setValue(300);
    component.submit();
    expect(emitted).toEqual([
      { enabled: true, policy: 'CUSTOM', graceDays: 5, fee: { kind: 'FIXED', amount: 300 }, confirmLegal: true },
    ]);
  });

  it('reopens a saved custom policy as it was entered, to be confirmed again', async () => {
    await render(ORG_DEFAULT, {
      enabled: true,
      policy: 'CUSTOM',
      graceDays: 3,
      fee: { kind: 'PERCENT', percent: 5 },
      confirmLegal: true,
      confirmedPolicy: { source: 'CUSTOM', graceDays: 3, fee: { kind: 'PERCENT', percent: '5.00' } },
    });

    expect(component.form.getRawValue()).toMatchObject({
      enabled: true,
      policy: 'CUSTOM',
      graceDays: 3,
      basis: 'PERCENT',
      percent: 5,
      confirmLegal: false,
    });
  });
});
