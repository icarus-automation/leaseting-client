import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { MessageService } from 'primeng/api';
import { of } from 'rxjs';

import type { OnboardingDetail } from '../../../core/models/onboarding.types';
import { ConfirmService } from '../../../shared/ui/confirm/confirm.service';
import { OnboardingsService } from '../services/onboardings.service';
import { OnboardingWizard } from './onboarding-wizard';

describe('OnboardingWizard', () => {
  const confirm = { danger: vi.fn() };
  const params = convertToParamMap({ id: 'onboarding-1' });

  beforeEach(async () => {
    confirm.danger.mockClear();
    await TestBed.configureTestingModule({
      imports: [OnboardingWizard],
      providers: [
        MessageService,
        { provide: ConfirmService, useValue: confirm },
        { provide: OnboardingsService, useValue: { get: () => of(null) } },
        { provide: Router, useValue: { navigate: vi.fn() } },
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: params }, paramMap: of(params) } },
      ],
    })
      // Only the cancel question is under test, not the ten steps.
      .overrideComponent(OnboardingWizard, { set: { template: '', templateUrl: undefined, imports: [] } })
      .compileComponents();
  });

  it.each([
    { who: 'the tenant', resident: { firstName: 'Ana', lastName: 'Reyes' }, named: 'Stop onboarding Ana Reyes?' },
    { who: 'no one before a tenant is picked', resident: null, named: 'Stop onboarding this tenant?' },
  ])('names $who before cancelling', ({ resident, named }) => {
    const wizard = TestBed.createComponent(OnboardingWizard).componentInstance;
    wizard.detail.set({ resident } as OnboardingDetail);

    wizard.confirmCancel();

    expect(confirm.danger).toHaveBeenCalledWith(
      expect.objectContaining({
        header: 'Cancel onboarding?',
        message: expect.stringContaining(named),
        acceptLabel: 'Cancel onboarding',
      }),
    );
  });
});
