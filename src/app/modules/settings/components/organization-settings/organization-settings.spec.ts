import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MessageService } from 'primeng/api';

import { AuthService } from '../../../../core/auth/auth.service';
import { API_BASE_URL } from '../../../../core/config/api';
import { OrganizationSettings } from './organization-settings';

describe('OrganizationSettings', () => {
  const url = `${API_BASE_URL}/organization`;
  const profile = {
    id: 'org-1',
    name: 'Acme Rentals',
    addressLine: '12 Osmeña Blvd',
    city: 'Cebu City',
    contactEmail: 'office@acme.test',
    contactPhone: '(02) 8123 4567',
    officeHours: '',
  };
  const canEdit = signal(true);
  let fixture: ComponentFixture<OrganizationSettings>;
  let component: OrganizationSettings;
  let http: HttpTestingController;

  beforeEach(async () => {
    canEdit.set(true);
    await TestBed.configureTestingModule({
      imports: [OrganizationSettings],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        MessageService,
        { provide: AuthService, useValue: { can: () => canEdit() } },
      ],
    }).compileComponents();

    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(OrganizationSettings);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    http.verify();
    fixture.destroy();
  });

  function flushGet(body: typeof profile = profile): void {
    const req = http.expectOne(url);
    expect(req.request.method).toBe('GET');
    req.flush(body);
    fixture.detectChanges();
  }

  it('does not PATCH when the form is invalid', () => {
    flushGet();
    component.form.controls.name.setValue('');

    component.submit();
    fixture.detectChanges();

    http.expectNone(url);
    expect(component.form.touched).toBe(true);
    expect(component.state()).toEqual({
      kind: 'ready',
      profile,
      save: { kind: 'failed', message: 'Enter a company name.' },
    });
  });

  describe('contact email', () => {
    const field = () => fixture.nativeElement.querySelector('#organization-contact-email') as HTMLInputElement;
    const text = () => (fixture.nativeElement.textContent as string).replace(/\s+/g, ' ');

    it("shows the saved address and says what it is for", () => {
      flushGet();

      expect(field().value).toBe('office@acme.test');
      expect(field().readOnly).toBe(false);
      expect(text()).toContain("Tenants' replies to Leaseting emails go to this address.");
    });

    it('is read-only for someone who cannot edit the organization', () => {
      canEdit.set(false);
      flushGet();

      expect(field().readOnly).toBe(true);
      expect(fixture.nativeElement.querySelector('button[type="submit"]')).toBeNull();
    });

    it('names a bad address under the field, without saving', () => {
      flushGet();
      component.form.controls.contactEmail.setValue('not an email');

      component.submit();
      fixture.detectChanges();

      http.expectNone(url);
      expect(fixture.nativeElement.querySelector('#organization-contact-email-error').textContent).toContain(
        'Enter a valid email address.',
      );
      expect(field().getAttribute('aria-invalid')).toBe('true');
    });

    it('can be cleared', () => {
      flushGet();
      component.form.controls.contactEmail.setValue('');

      component.submit();

      const req = http.expectOne({ method: 'PATCH', url });
      expect(req.request.body).toMatchObject({ contactEmail: '' });
      req.flush({ ...profile, contactEmail: null });
      expect(component.form.controls.contactEmail.value).toBe('');
    });
  });

  describe('contact phone and office hours', () => {
    const field = (id: string) => fixture.nativeElement.querySelector(`#${id}`) as HTMLInputElement | null;

    it('saves both, and clears one left blank', () => {
      flushGet();
      expect(field('organization-contact-phone')?.value).toBe('(02) 8123 4567');
      component.form.patchValue({ contactPhone: '', officeHours: 'Mon to Sat, 9 AM to 6 PM' });

      component.submit();

      const req = http.expectOne({ method: 'PATCH', url });
      expect(req.request.body).toMatchObject({ contactPhone: null, officeHours: 'Mon to Sat, 9 AM to 6 PM' });
      req.flush({ ...profile, contactPhone: null, officeHours: 'Mon to Sat, 9 AM to 6 PM' });
    });

    it('names a bad phone number under the field, without saving', () => {
      flushGet();
      component.form.controls.contactPhone.setValue('call us');

      component.submit();
      fixture.detectChanges();

      http.expectNone(url);
      expect(fixture.nativeElement.querySelector('#organization-contact-phone-error').textContent).toContain(
        'Enter a phone number',
      );
    });

    it('hides them and leaves them out of the save on an older API', () => {
      const { id, name, addressLine, city, contactEmail } = profile;
      const older = { id, name, addressLine, city, contactEmail };
      http.expectOne(url).flush(older);
      fixture.detectChanges();
      expect(field('organization-contact-phone')).toBeNull();

      component.submit();

      const req = http.expectOne({ method: 'PATCH', url });
      expect(Object.keys(req.request.body as object)).toEqual(['name', 'addressLine', 'city', 'contactEmail']);
      req.flush(older);
    });
  });

  it('does not PATCH when a viewer submits', () => {
    canEdit.set(false);
    flushGet();

    component.submit();

    http.expectNone(url);
  });

  it('does not PATCH a second submit while saving', () => {
    flushGet();
    component.form.setValue({
      name: 'Acme Rentals',
      addressLine: '12 Osmeña Blvd',
      city: 'Cebu City',
      contactEmail: 'office@acme.test',
      contactPhone: '',
      officeHours: '',
    });

    component.submit();
    const pending = http.match({ method: 'PATCH', url });
    expect(pending).toHaveLength(1);

    component.submit();
    expect(http.match({ method: 'PATCH', url })).toHaveLength(0);

    pending[0].flush(profile);
  });

  it('ignores a stale GET after Retry', () => {
    const first = http.expectOne(url);
    component.load();
    const second = http.expectOne(url);

    first.flush({ id: 'org-1', name: 'Stale Name', addressLine: null, city: null });
    expect(component.state().kind).toBe('loading');

    second.flush({ id: 'org-1', name: 'Fresh Name', addressLine: null, city: null });
    expect(component.state()).toMatchObject({
      kind: 'ready',
      profile: { name: 'Fresh Name' },
    });
  });
});
