import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import type { ResidentResponse } from '../../../../core/models/resident.types';
import { ConfirmService } from '../../../../shared/ui/confirm/confirm.service';
import { PhotoPicker } from '../../../../shared/ui/photo-picker/photo-picker';
import { ResidentsService } from '../../services/residents.service';
import { ResidentFormDialog } from './resident-form-dialog';

const RESIDENT: ResidentResponse = {
  id: 'resident-1',
  firstName: 'Lauren',
  lastName: 'Tan',
  email: 'lauren@example.com',
  contactNo: '09193456789',
  photoUrl: null,
  notes: null,
  createdAt: '2026-10-01T00:00:00.000Z',
  updatedAt: '2026-10-01T00:00:00.000Z',
};

describe('ResidentFormDialog', () => {
  let fixture: ComponentFixture<ResidentFormDialog>;
  let component: ResidentFormDialog;
  let residentsApi: { update: ReturnType<typeof vi.fn>; create: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    residentsApi = { update: vi.fn().mockReturnValue(of(RESIDENT)), create: vi.fn().mockReturnValue(of(RESIDENT)) };
    await TestBed.configureTestingModule({
      imports: [ResidentFormDialog],
      providers: [
        { provide: ResidentsService, useValue: residentsApi },
        { provide: ConfirmService, useValue: { danger: vi.fn() } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ResidentFormDialog);
    component = fixture.componentInstance;
  });

  afterEach(() => fixture.destroy());

  async function open(kind: 'tenant' | 'owner', resident: ResidentResponse | null = RESIDENT): Promise<void> {
    fixture.componentRef.setInput('resident', resident);
    fixture.componentRef.setInput('kind', kind);
    fixture.componentRef.setInput('visible', true);
    fixture.detectChanges();
    await fixture.whenStable();
  }

  it('names the dialog after what the resident is', async () => {
    await open('owner');
    expect(component.heading()).toBe('Edit owner');

    fixture.componentRef.setInput('kind', 'tenant');
    expect(component.heading()).toBe('Edit tenant');

    fixture.componentRef.setInput('resident', null);
    expect(component.heading()).toBe('New tenant');
  });

  it('keeps Save off until a valid change is made, and off again once it is undone', async () => {
    await open('tenant');
    expect(component.canSubmit()).toBe(false);

    const firstName = component.form.controls.firstName;
    firstName.setValue('Laurenne');
    firstName.markAsDirty();
    expect(component.canSubmit()).toBe(true);

    firstName.setValue('');
    expect(component.canSubmit()).toBe(false);

    firstName.setValue('Lauren');
    expect(component.canSubmit()).toBe(false);
  });

  it('follows the name fields for the initials on the photo', async () => {
    await open('tenant');
    expect(component.fullName()).toBe('Lauren Tan');

    await open('tenant', null);
    expect(component.fullName()).toBe('');
    component.form.controls.lastName.setValue('Cruz');
    expect(component.fullName()).toBe('Cruz');
  });

  it('counts a new photo as a change', async () => {
    await open('tenant');

    component.onPhotoChange(new File(['x'], 'me.png', { type: 'image/png' }));

    expect(component.canSubmit()).toBe(true);
  });

  it('keeps the photo and what was typed once a photo is picked and cropped', async () => {
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:preview');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    await open('tenant', null);
    component.form.controls.firstName.setValue('Maria');
    const input = document.querySelector<HTMLInputElement>('app-photo-picker input[type="file"]')!;
    const photo = new File(['x'], 'me.png', { type: 'image/png' });
    Object.defineProperty(input, 'files', { value: [photo], configurable: true });
    input.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    await fixture.whenStable();

    const picker = fixture.debugElement.query((node) => node.componentInstance instanceof PhotoPicker)
      .componentInstance as PhotoPicker;
    expect(picker.cropping()).toBe(true);
    picker.onCropped(photo);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(component.form.controls.firstName.value).toBe('Maria');
    expect(component.photoTouched()).toBe(true);
    expect(picker.previewUrl()).toBe('blob:preview');
    vi.restoreAllMocks();
  });

  it('sends the contact number as +63 once it is retyped', async () => {
    await open('tenant');
    const contact = component.form.controls.contactNo;
    contact.setValue('+63 917 123 4567');
    contact.markAsDirty();

    component.onSubmit();

    expect(residentsApi.update).toHaveBeenCalledWith(
      'resident-1',
      expect.objectContaining({ contactNo: '+63 917 123 4567' }),
      null,
      false,
    );
  });
});
