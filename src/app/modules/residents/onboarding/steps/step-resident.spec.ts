import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';

import type { OnboardingDetail, ResidentStepData } from '../../../../core/models/onboarding.types';
import type { ResidentResponse } from '../../../../core/models/resident.types';
import { ResidentsService } from '../../services/residents.service';
import { StepResident } from './step-resident';

function resident(email: string | null): ResidentResponse {
  return {
    id: 't-1',
    firstName: 'Ana',
    lastName: 'Reyes',
    email,
    contactNo: '09171234567',
    photoUrl: null,
    notes: null,
    createdAt: '2026-11-01T00:00:00.000Z',
    updatedAt: '2026-11-01T00:00:00.000Z',
  };
}

describe('StepResident', () => {
  const residents = { list: vi.fn(), get: vi.fn(), create: vi.fn(), update: vi.fn() };
  let fixture: ComponentFixture<StepResident>;
  let step: StepResident;
  let saved: ResidentStepData[];

  async function render(picked: OnboardingDetail['resident'] = null): Promise<void> {
    residents.list.mockReturnValue(of({ data: [], meta: { total: 0, page: 1, limit: 8, lastPage: 1 } }));
    await TestBed.configureTestingModule({
      imports: [StepResident],
      providers: [{ provide: ResidentsService, useValue: residents }],
    }).compileComponents();
    fixture = TestBed.createComponent(StepResident);
    step = fixture.componentInstance;
    saved = [];
    step.next.subscribe((data) => saved.push(data));
    fixture.componentRef.setInput('detail', { resident: picked } as OnboardingDetail);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  afterEach(() => {
    fixture.destroy();
    vi.resetAllMocks();
  });

  const page = () => fixture.nativeElement as HTMLElement;
  const error = (id: string) => page().querySelector(`#${id}-error`)?.textContent?.trim();

  function pick(email: string | null): void {
    step.pick(resident(email));
    fixture.detectChanges();
    fixture.detectChanges();
  }

  describe('a new tenant', () => {
    beforeEach(async () => {
      await render();
      step.creating.set(true);
      step.createForm.setValue({ firstName: 'Ana', lastName: 'Reyes', contactNo: '09171234567', email: '' });
      fixture.detectChanges();
    });

    it('needs an email, and says so under the field', () => {
      step.createResident();
      fixture.detectChanges();

      expect(error('ob-email')).toBe("Enter the tenant's email.");
      expect(page().querySelector('#ob-email')?.getAttribute('aria-invalid')).toBe('true');
      expect(residents.create).not.toHaveBeenCalled();
    });

    it('needs a valid one', () => {
      step.createForm.controls.email.setValue('ana');
      step.createResident();
      fixture.detectChanges();

      expect(error('ob-email')).toBe('Enter a valid email address.');
      expect(residents.create).not.toHaveBeenCalled();
    });

    it('is created with it', () => {
      residents.create.mockReturnValue(of(resident('ana@example.com')));
      step.createForm.controls.email.setValue('ana@example.com');
      step.createResident();

      expect(residents.create).toHaveBeenCalledWith(expect.objectContaining({ email: 'ana@example.com' }));
    });
  });

  describe('a tenant already on file', () => {
    it('goes straight on when they have an email', async () => {
      await render();
      pick('ana@example.com');

      step.submit();

      expect(page().querySelector('#ob-missing-email')).toBeNull();
      expect(saved).toEqual([{ residentId: 't-1' }]);
      expect(residents.update).not.toHaveBeenCalled();
    });

    it('asks for the email they are missing, and waits for it', async () => {
      await render();
      pick(null);

      step.submit();
      fixture.detectChanges();

      expect(error('ob-missing-email')).toBe("Enter the tenant's email.");
      expect(saved).toEqual([]);
    });

    it('saves the email on the tenant, then goes on', async () => {
      residents.update.mockReturnValue(of(resident('ana@example.com')));
      await render();
      pick(null);

      step.emailForm.setValue({ email: 'ana@example.com' });
      step.submit();

      expect(residents.update).toHaveBeenCalledWith('t-1', { email: 'ana@example.com' });
      expect(saved).toEqual([{ residentId: 't-1' }]);
    });

    it("shows the API's reason and stays when the email is refused", async () => {
      residents.update.mockReturnValue(
        throwError(() => new HttpErrorResponse({ status: 409, error: { statusCode: 409, message: 'Email already in use' } })),
      );
      await render();
      pick(null);

      step.emailForm.setValue({ email: 'ana@example.com' });
      step.submit();
      fixture.detectChanges();

      expect(page().textContent).toContain('Email already in use');
      expect(saved).toEqual([]);
    });

    it('looks the email up for a tenant an earlier save picked', async () => {
      residents.get.mockReturnValue(of(resident(null)));
      await render({ id: 't-1', firstName: 'Ana', lastName: 'Reyes' });

      expect(residents.get).toHaveBeenCalledWith('t-1');
      expect(page().querySelector('#ob-missing-email')).not.toBeNull();
      expect(page().querySelector('app-avatar')?.textContent?.trim()).toBe('AR');
    });

    it('shows their photo, whether just picked or looked up from an earlier save', async () => {
      const withPhoto = { ...resident('ana@example.com'), photoUrl: 'https://cdn.example/ana.jpg' };
      const photo = () => page().querySelector('app-avatar img')?.getAttribute('src');
      residents.get.mockReturnValue(of(withPhoto));
      await render({ id: 't-1', firstName: 'Ana', lastName: 'Reyes' });
      expect(photo()).toBe('https://cdn.example/ana.jpg');

      pick('ana@example.com');
      expect(photo()).toBeUndefined();

      step.pick(withPhoto);
      fixture.detectChanges();
      expect(photo()).toBe('https://cdn.example/ana.jpg');
    });
  });
});
