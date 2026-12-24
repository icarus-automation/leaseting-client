import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import type { PropertyFloorItem } from '../../../../core/models/property.types';
import { ConfirmService } from '../../../../shared/ui/confirm/confirm.service';
import { PhotoPicker } from '../../../../shared/ui/photo-picker/photo-picker';
import { FloorsService } from '../../services/floors.service';
import { FloorFormDialog } from './floor-form-dialog';

const FLOOR = {
  id: 'floor-1',
  level: 2,
  name: 'Mezzanine',
  planImageUrl: 'https://cdn.example/plan.png',
  planThumbUrl: 'https://cdn.example/plan-thumb.png',
} as PropertyFloorItem;

describe('FloorFormDialog', () => {
  let fixture: ComponentFixture<FloorFormDialog>;
  let component: FloorFormDialog;
  let floors: { create: ReturnType<typeof vi.fn>; update: ReturnType<typeof vi.fn> };

  const picked = new File(['x'], 'plan.png', { type: 'image/png' });
  const cropped = new File(['y'], 'plan.png', { type: 'image/png' });
  const picker = () => fixture.debugElement.query((node) => node.componentInstance instanceof PhotoPicker).componentInstance as PhotoPicker;

  async function open(floor: PropertyFloorItem | null): Promise<void> {
    fixture.componentRef.setInput('propertyId', 'property-1');
    fixture.componentRef.setInput('floor', floor);
    fixture.componentRef.setInput('visible', true);
    await settle();
  }

  async function settle(): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  async function pick(): Promise<void> {
    const input = document.querySelector<HTMLInputElement>('app-photo-picker input[type="file"]')!;
    Object.defineProperty(input, 'files', { value: [picked], configurable: true });
    input.dispatchEvent(new Event('change'));
    await settle();
  }

  beforeEach(async () => {
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:plan');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    floors = { create: vi.fn().mockReturnValue(of(FLOOR)), update: vi.fn().mockReturnValue(of(FLOOR)) };
    await TestBed.configureTestingModule({
      imports: [FloorFormDialog],
      providers: [
        { provide: FloorsService, useValue: floors },
        { provide: ConfirmService, useValue: { danger: vi.fn() } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(FloorFormDialog);
    component = fixture.componentInstance;
  });

  afterEach(() => {
    fixture.destroy();
    vi.restoreAllMocks();
  });

  it('will not save half a crop', async () => {
    await open(null);
    await pick();
    expect(picker().cropping()).toBe(true);

    component.onSubmit();

    expect(component.errorMessage()).toBe('Finish cropping the floor plan first.');
    expect(floors.create).not.toHaveBeenCalled();

    picker().closeCropper();
    expect(component.errorMessage()).toBeNull();
  });

  it('uploads the cropped plan and keeps what was typed', async () => {
    await open(null);
    component.form.setValue({ level: 3, name: 'Roof deck' });
    await pick();
    picker().onCropped(cropped);
    await settle();

    component.onSubmit();

    expect(floors.create).toHaveBeenCalledWith('property-1', { level: 3, name: 'Roof deck' }, cropped);
  });

  it('removes the saved plan only when asked', async () => {
    await open(FLOOR);
    expect(component.canSubmit()).toBe(false);

    picker().remove();
    expect(component.canSubmit()).toBe(true);
    component.onSubmit();

    expect(floors.update).toHaveBeenCalledWith('floor-1', { level: 2, name: 'Mezzanine' }, null, true);
  });
});
