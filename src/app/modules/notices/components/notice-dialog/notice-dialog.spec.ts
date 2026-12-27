import { Component, input, model, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';

import { AuthService } from '../../../../core/auth/auth.service';
import type { Announcement } from '../../../../core/models/announcement.types';
import type { PropertyListItem } from '../../../../core/models/property.types';
import { FormDialog } from '../../../../shared/ui/form-dialog/form-dialog';
import { manilaTodayDate } from '../../../../shared/utils/date.util';
import { UnitsService } from '../../../properties/services/units.service';
import { AnnouncementsService } from '../../services/announcements.service';
import { NoticeDialog, type NoticeSaved } from './notice-dialog';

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
}

const PROPERTIES = [
  { id: 'prop-1', name: 'Brickstone' },
  { id: 'prop-2', name: 'Sunrise Tower' },
] as PropertyListItem[];

const DRAFT: Announcement = {
  id: 'notice-1',
  title: 'Lift maintenance',
  body: 'Use the stairs on Monday.',
  status: 'DRAFT',
  audience: 'UNITS',
  property: { id: 'prop-1', name: 'Brickstone' },
  units: [{ id: 'unit-old', unitNo: '99' }],
  publishedAt: null,
  expiresOn: null,
  editedAt: null,
  removedAt: null,
  createdAt: '2026-12-19T04:00:00.000Z',
  updatedAt: '2026-12-19T04:00:00.000Z',
};
const ACTIVE: Announcement = { ...DRAFT, status: 'ACTIVE', publishedAt: '2026-12-20T04:00:00.000Z' };

const dayFromToday = (days: number) => {
  const day = manilaTodayDate();
  day.setDate(day.getDate() + days);
  return day;
};

describe('NoticeDialog', () => {
  const api = { create: vi.fn(), update: vi.fn(), publish: vi.fn() };
  const units = { listAt: vi.fn() };
  const hasEveryProperty = signal(true);
  let fixture: ComponentFixture<NoticeDialog>;
  let component: NoticeDialog;
  let saved: NoticeSaved[];
  let failures: number;

  beforeEach(async () => {
    hasEveryProperty.set(true);
    units.listAt.mockReturnValue(
      of([
        { id: 'unit-10', unitNo: '10' },
        { id: 'unit-2', unitNo: '2' },
      ]),
    );
    await TestBed.configureTestingModule({
      imports: [NoticeDialog],
      providers: [
        { provide: AnnouncementsService, useValue: api },
        { provide: UnitsService, useValue: units },
        { provide: AuthService, useValue: { can: () => true, hasEveryProperty } },
      ],
    })
      .overrideComponent(NoticeDialog, { remove: { imports: [FormDialog] }, add: { imports: [FormDialogStub] } })
      .compileComponents();

    fixture = TestBed.createComponent(NoticeDialog);
    component = fixture.componentInstance;
    saved = [];
    failures = 0;
    component.saved.subscribe((event) => saved.push(event));
    component.failed.subscribe(() => failures++);
    fixture.componentRef.setInput('properties', PROPERTIES);
  });

  afterEach(() => {
    fixture.destroy();
    vi.clearAllMocks();
  });

  async function open(notice: Announcement | null = null): Promise<void> {
    fixture.componentRef.setInput('notice', notice);
    fixture.componentRef.setInput('visible', true);
    await fixture.whenStable();
  }

  function button(label: string): HTMLButtonElement {
    const buttons: HTMLButtonElement[] = [...fixture.nativeElement.querySelectorAll('button')];
    const found = buttons.find((element) => element.textContent?.trim() === label);
    if (!found) throw new Error(`No button "${label}"`);
    return found;
  }

  async function type(id: string, value: string): Promise<void> {
    const field = fixture.nativeElement.querySelector(`#${id}`) as HTMLInputElement;
    field.value = value;
    field.dispatchEvent(new Event('input'));
    await fixture.whenStable();
  }

  const text = (): string => fixture.nativeElement.textContent;

  it('publishes a new notice to every property, trimmed and without an end date', async () => {
    await open();
    await type('notice-title', '  Water interruption ');
    await type('notice-body', ' No water from 9 AM to noon. ');
    api.create.mockReturnValue(of(ACTIVE));

    button('Publish').click();
    await fixture.whenStable();

    expect(api.create).toHaveBeenCalledWith(
      {
        title: 'Water interruption',
        body: 'No water from 9 AM to noon.',
        audience: 'ORGANIZATION',
        propertyId: null,
        unitIds: [],
        expiresOn: null,
      },
      true,
    );
    expect(saved).toEqual([{ notice: ACTIVE, submit: 'publish' }]);
    expect(component.visible()).toBe(false);
  });

  it('saves a draft without publishing it', async () => {
    await open();
    await type('notice-title', 'Water interruption');
    await type('notice-body', 'No water.');
    api.create.mockReturnValue(of(DRAFT));

    button('Save draft').click();

    expect(api.create).toHaveBeenCalledWith(expect.objectContaining({ title: 'Water interruption' }), false);
    expect(saved[0].submit).toBe('draft');
  });

  it('asks for a title, a message, a property, and units before it sends anything', async () => {
    await open();
    component.chooseAudience('PROPERTY');
    button('Publish').click();
    await fixture.whenStable();
    expect(text()).toContain('Give the notice a title.');
    expect(text()).toContain('Write the message.');
    expect(text()).toContain('Pick a property.');

    await type('notice-title', 'Water interruption');
    await type('notice-body', 'No water.');
    component.form.controls.propertyId.setValue('prop-1');
    component.chooseAudience('UNITS');
    button('Publish').click();
    await fixture.whenStable();
    expect(text()).toContain('Pick at least one unit.');
    expect(api.create).not.toHaveBeenCalled();
  });

  it('lists the units of the chosen property in order, with one archived since still on the notice', async () => {
    await open(DRAFT);

    const labels = [...fixture.nativeElement.querySelectorAll('app-unit-picker li')] as HTMLElement[];
    expect(units.listAt).toHaveBeenCalledWith('prop-1');
    expect(labels.map((item) => item.textContent?.trim())).toEqual(['2', '10', '99']);
    expect(text()).toContain('1 unit picked');

    labels[0].querySelector('input')!.click();
    await fixture.whenStable();
    expect(component.form.controls.unitIds.value).toEqual(['unit-old', 'unit-2']);
  });

  it('saves a draft before publishing it, so the version shown is the one edited', async () => {
    await open(DRAFT);
    await type('notice-title', 'Lift repair');
    api.update.mockReturnValue(of({ ...DRAFT, title: 'Lift repair' }));
    api.publish.mockReturnValue(of(ACTIVE));

    button('Publish').click();

    expect(api.update).toHaveBeenCalledWith(
      'notice-1',
      expect.objectContaining({ title: 'Lift repair', audience: 'UNITS', propertyId: 'prop-1', unitIds: ['unit-old'] }),
    );
    expect(api.publish).toHaveBeenCalledWith('notice-1');
    expect(saved).toEqual([{ notice: ACTIVE, submit: 'publish' }]);
  });

  it('keeps the notice open with the reason when saving fails, and has the list reload', async () => {
    await open(DRAFT);
    const removed = new HttpErrorResponse({
      status: 409,
      error: { statusCode: 409, message: 'This notice was removed. Write a new one instead.' },
    });
    api.update.mockReturnValue(throwError(() => removed));

    button('Publish').click();
    await fixture.whenStable();

    expect(text()).toContain('This notice was removed. Write a new one instead.');
    expect(component.visible()).toBe(true);
    expect(failures).toBe(1);
    expect(saved).toEqual([]);
  });

  it('offers only Save changes on a published notice, once something changed', async () => {
    await open(ACTIVE);

    expect(() => button('Publish')).toThrow();
    expect(button('Save changes').disabled).toBe(true);

    component.chooseAudience('PROPERTY');
    await fixture.whenStable();
    expect(button('Save changes').disabled).toBe(false);
    api.update.mockReturnValue(of(ACTIVE));
    button('Save changes').click();
    expect(api.update).toHaveBeenCalledWith('notice-1', expect.objectContaining({ audience: 'PROPERTY', unitIds: [] }));
  });

  it('refuses a last day that has passed, except the one an expired notice already had', async () => {
    const yesterday = dayFromToday(-1);
    const iso = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, '0')}-${String(yesterday.getDate()).padStart(2, '0')}`;
    await open({ ...ACTIVE, status: 'EXPIRED', expiresOn: iso });
    const { expiresOn } = component.form.controls;

    expect(expiresOn.valid).toBe(true);
    expiresOn.setValue(dayFromToday(-2));
    expect(expiresOn.errors).toEqual({ past: true });
    expiresOn.setValue(dayFromToday(0));
    expect(expiresOn.valid).toBe(true);
  });

  it('does not offer every property to someone limited to some', async () => {
    hasEveryProperty.set(false);
    await open();

    expect(component.audience()).toBe('PROPERTY');
    expect(component.audienceOptions().map((option) => option.value)).toEqual(['PROPERTY', 'UNITS']);
  });
});
