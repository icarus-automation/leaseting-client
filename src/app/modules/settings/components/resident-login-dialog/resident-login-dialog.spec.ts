import { Component, input, model } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';

import type { PortalAccessResponse } from '../../../../core/models/portal-access.types';
import type { ResidentListItem } from '../../../../core/models/resident.types';
import { FormDialog } from '../../../../shared/ui/form-dialog/form-dialog';
import { ResidentLoginsService } from '../../services/resident-logins.service';
import { RESIDENT_LOGIN_HELPER_TEXT } from '../../utils/resident-login.util';
import { ResidentLoginDialog } from './resident-login-dialog';

@Component({
  selector: 'app-form-dialog',
  template: '<ng-content /><ng-content select="[dialog-footer]" />',
})
class FormDialogStub {
  readonly visible = model(false);
  readonly heading = input('');
  readonly subheading = input<string | null>(null);
  readonly width = input('');
  readonly dirty = input(false);

  requestClose(): void {
    this.visible.set(false);
  }

  focusFirstField(): void {
    /* no-op stub */
  }
}

const RESIDENT: ResidentListItem = {
  id: 't-1',
  firstName: 'Tess',
  lastName: 'Tenant',
  email: 'tess@example.com',
  contactNo: '09171234567',
  photoUrl: null,
  notes: null,
  createdAt: '2026-10-01T00:00:00.000Z',
  updatedAt: '2026-10-01T00:00:00.000Z',
  outstandingBalance: '0.00',
  unpaidBillCount: 0,
  maxDaysOverdue: 0,
};

const INVITED: PortalAccessResponse = {
  residentId: 't-1',
  status: 'INVITED',
  email: 'tess@example.com',
  appAccountDeletedAt: null,
};

const NO_LOGIN: PortalAccessResponse = {
  residentId: 't-1',
  status: 'INACTIVE',
  email: null,
  appAccountDeletedAt: null,
};

describe('ResidentLoginDialog', () => {
  const logins = { searchActive: vi.fn(), access: vi.fn(), activate: vi.fn() };
  let fixture: ComponentFixture<ResidentLoginDialog>;
  let component: ResidentLoginDialog;
  let invited: string[];

  const text = (): string => fixture.nativeElement.textContent as string;
  const primary = (): HTMLButtonElement => fixture.nativeElement.querySelector('button[type="submit"]');

  async function pickResident(): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, 300));
    component.form.controls.residentId.setValue('t-1');
    fixture.detectChanges();
  }

  beforeEach(async () => {
    Object.values(logins).forEach((fn) => fn.mockReset());
    logins.searchActive.mockReturnValue(of([RESIDENT]));
    logins.access.mockReturnValue(of(NO_LOGIN));
    logins.activate.mockReturnValue(of(INVITED));

    await TestBed.configureTestingModule({
      imports: [ResidentLoginDialog],
      providers: [{ provide: ResidentLoginsService, useValue: logins }],
    })
      .overrideComponent(ResidentLoginDialog, {
        remove: { imports: [FormDialog] },
        add: { imports: [FormDialogStub] },
      })
      .compileComponents();

    fixture = TestBed.createComponent(ResidentLoginDialog);
    component = fixture.componentInstance;
    invited = [];
    component.invited.subscribe((email) => invited.push(email));
    fixture.componentRef.setInput('visible', true);
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('offers active tenants and says they are emailed an invite', async () => {
    await new Promise((resolve) => setTimeout(resolve, 300));

    expect(logins.searchActive).toHaveBeenCalledWith('');
    expect(text()).toContain(RESIDENT_LOGIN_HELPER_TEXT);
    expect(component.residentOptions().map((option) => option.id)).toEqual(['t-1']);
  });

  it('wants a tenant and an email before it calls the API', () => {
    component.submit();
    fixture.detectChanges();

    expect(text()).toContain('Pick the tenant this login is for.');
    expect(text()).toContain('Enter the email they will sign in with.');
    expect(logins.activate).not.toHaveBeenCalled();
  });

  it('fills the email from the tenant, sends the invite and closes, with no password shown', async () => {
    await pickResident();
    expect(component.form.controls.email.value).toBe('tess@example.com');
    expect(primary().textContent?.trim()).toBe('Send invite');

    component.submit();
    fixture.detectChanges();

    expect(logins.activate).toHaveBeenCalledWith('t-1', 'tess@example.com');
    expect(component.visible()).toBe(false);
    expect(invited).toEqual(['tess@example.com']);
    expect(text()).not.toMatch(/temporary password/i);
  });

  it("stays open with the API's reason when the invite is refused", async () => {
    logins.activate.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 409, error: { statusCode: 409, message: 'Email already in use' } })),
    );
    await pickResident();

    component.submit();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain('Email already in use');
    expect(component.visible()).toBe(true);
    expect(invited).toEqual([]);
  });

  it.each(['INVITED', 'ACTIVE', 'DISABLED'] as const)(
    'will not set a second login up for a tenant whose login is %s',
    async (status) => {
      logins.access.mockReturnValue(of({ ...INVITED, status }));
      await pickResident();

      component.submit();
      fixture.detectChanges();

      expect(text()).toContain('This tenant already has a login.');
      expect(logins.activate).not.toHaveBeenCalled();
      expect(primary().disabled).toBe(true);
    },
  );

  it('invites a tenant who deleted their app account again, and says so first', async () => {
    logins.access.mockReturnValue(
      of({ ...NO_LOGIN, email: 'tess@example.com', appAccountDeletedAt: '2026-11-17T05:00:00.000Z' }),
    );
    await pickResident();

    const note = fixture.nativeElement.querySelector('[role="status"]') as HTMLElement;
    expect(note.textContent).toContain('This tenant deleted their app account on Nov 17, 2026.');
    expect(note.textContent).toContain('agree to the privacy notice again');
    expect(text()).not.toContain('This tenant already has a login.');

    component.submit();
    fixture.detectChanges();

    expect(logins.activate).toHaveBeenCalledWith('t-1', 'tess@example.com');
    expect(invited).toEqual(['tess@example.com']);
  });
});
