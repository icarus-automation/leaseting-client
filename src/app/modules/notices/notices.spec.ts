import { Component, input, model, output, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';
import { of, throwError } from 'rxjs';

import { AuthService } from '../../core/auth/auth.service';
import type { Announcement } from '../../core/models/announcement.types';
import type { PropertyListItem } from '../../core/models/property.types';
import { type ConfirmOptions, ConfirmService } from '../../shared/ui/confirm/confirm.service';
import { PropertiesService } from '../properties/services/properties.service';
import { NoticeDialog, type NoticeSaved } from './components/notice-dialog/notice-dialog';
import { Notices } from './notices';
import { AnnouncementsService } from './services/announcements.service';

@Component({ selector: 'app-notice-dialog', template: '' })
class NoticeDialogStub {
  readonly visible = model(false);
  readonly notice = input<Announcement | null>(null);
  readonly properties = input<PropertyListItem[]>([]);
  readonly saved = output<NoticeSaved>();
  readonly failed = output<void>();
}

const EVERYWHERE: Announcement = {
  id: 'notice-1',
  title: 'Holiday office hours',
  body: 'The office is closed on December 30.',
  status: 'ACTIVE',
  audience: 'ORGANIZATION',
  property: null,
  units: [],
  publishedAt: '2026-12-20T04:00:00.000Z',
  expiresOn: '2026-12-31',
  editedAt: null,
  removedAt: null,
  createdAt: '2026-12-19T04:00:00.000Z',
  updatedAt: '2026-12-20T04:00:00.000Z',
};
const AT_BRICKSTONE: Announcement = {
  ...EVERYWHERE,
  id: 'notice-2',
  title: 'Water interruption',
  audience: 'PROPERTY',
  property: { id: 'prop-1', name: 'Brickstone' },
};
const DRAFT: Announcement = { ...AT_BRICKSTONE, id: 'notice-3', title: 'Lift repair', status: 'DRAFT', publishedAt: null };

const pageOf = (...data: Announcement[]) => of({ data, meta: { total: data.length, page: 1, limit: 20, lastPage: 1 } });

describe('Notices', () => {
  const api = { list: vi.fn(), publish: vi.fn(), remove: vi.fn() };
  const properties = { listAll: vi.fn() };
  const confirm = { danger: vi.fn(), proceed: vi.fn() };
  const toast = { add: vi.fn() };
  const hasEveryProperty = signal(true);
  let canManage: boolean;
  let fixture: ComponentFixture<Notices>;
  let component: Notices;

  beforeEach(async () => {
    canManage = true;
    hasEveryProperty.set(true);
    api.list.mockReturnValue(pageOf(EVERYWHERE, AT_BRICKSTONE));
    properties.listAll.mockReturnValue(
      of([
        { id: 'prop-1', name: 'Brickstone' },
        { id: 'prop-2', name: 'Sunrise Tower' },
      ]),
    );
    await TestBed.configureTestingModule({
      imports: [Notices],
      providers: [
        provideRouter([]),
        { provide: AnnouncementsService, useValue: api },
        { provide: PropertiesService, useValue: properties },
        { provide: ConfirmService, useValue: confirm },
        { provide: MessageService, useValue: toast },
        {
          provide: AuthService,
          useValue: { can: (code: string) => code !== 'announcements:manage' || canManage, hasEveryProperty },
        },
      ],
    })
      .overrideComponent(Notices, { remove: { imports: [NoticeDialog] }, add: { imports: [NoticeDialogStub] } })
      .compileComponents();
  });

  afterEach(() => {
    fixture.destroy();
    vi.clearAllMocks();
  });

  async function show(): Promise<void> {
    fixture = TestBed.createComponent(Notices);
    component = fixture.componentInstance;
    await fixture.whenStable();
  }

  const labels = (): (string | null)[] =>
    ([...fixture.nativeElement.querySelectorAll('li button')] as HTMLElement[]).map((el) => el.getAttribute('aria-label'));
  const button = (label: string): HTMLButtonElement =>
    fixture.nativeElement.querySelector(`button[aria-label="${label}"]`) as HTMLButtonElement;
  const accept = (kind: 'danger' | 'proceed') => (confirm[kind].mock.calls[0] as [ConfirmOptions])[0].onAccept();

  it('opens on the active notices, each with who gets it and until when', async () => {
    await show();

    expect(api.list).toHaveBeenCalledWith({ page: 1, limit: 20, status: 'ACTIVE', propertyId: null });
    const rows = [...fixture.nativeElement.querySelectorAll('ul[aria-label="Notices"] > li')] as HTMLElement[];
    expect(rows[0].textContent).toContain('Holiday office hours');
    expect(rows[0].textContent).toContain('Every property');
    expect(rows[0].textContent).toContain('Shows until Dec 31, 2026');
    expect(rows[1].textContent).toContain('Brickstone');
  });

  it('asks for one status and one property at a time', async () => {
    await show();

    component.onPropertyChange('prop-1');
    component.onStatusChange('DRAFT');

    expect(api.list).toHaveBeenLastCalledWith({ page: 1, limit: 20, status: 'DRAFT', propertyId: 'prop-1' });
  });

  it('takes a notice down only after a confirmation', async () => {
    await show();
    button('Remove Water interruption').click();
    expect(api.remove).not.toHaveBeenCalled();
    expect(confirm.danger).toHaveBeenCalledWith(expect.objectContaining({ header: 'Remove notice?' }));

    api.remove.mockReturnValue(of({ ...AT_BRICKSTONE, status: 'REMOVED' }));
    accept('danger');

    expect(api.remove).toHaveBeenCalledWith('notice-2');
    expect(toast.add).toHaveBeenCalledWith(expect.objectContaining({ summary: 'Notice removed' }));
    expect(api.list).toHaveBeenCalledTimes(2);
  });

  it('publishes a draft from its row, saying who it will show to', async () => {
    api.list.mockReturnValue(pageOf(DRAFT));
    await show();
    button('Publish Lift repair').click();
    expect(confirm.proceed).toHaveBeenCalledWith(
      expect.objectContaining({ message: '“Lift repair” will show to tenants at Brickstone in Residence Care.' }),
    );

    api.publish.mockReturnValue(throwError(() => new Error('offline')));
    accept('proceed');
    expect(toast.add).toHaveBeenCalledWith(expect.objectContaining({ severity: 'error', summary: 'Could not publish the notice.' }));
    expect(component.busyId()).toBeNull();
  });

  it('moves to the tab the saved notice is in', async () => {
    await show();

    component.onSaved({ notice: DRAFT, submit: 'draft' });

    expect(component.status()).toBe('DRAFT');
    expect(api.list).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'DRAFT', page: 1 }));
    expect(toast.add).toHaveBeenCalledWith(expect.objectContaining({ summary: 'Draft saved' }));
  });

  it('lets someone limited to some properties change only the notices at them', async () => {
    hasEveryProperty.set(false);
    await show();

    expect(labels()).toEqual(['Edit Water interruption', 'Remove Water interruption']);
  });

  it('shows a viewer the notices without any way to change them', async () => {
    canManage = false;
    await show();

    expect(labels()).toEqual([]);
    expect(fixture.nativeElement.textContent).not.toContain('New notice');
    expect(fixture.nativeElement.textContent).toContain('The office is closed on December 30.');
  });

  it('leaves a removed notice as it was', async () => {
    api.list.mockReturnValue(pageOf({ ...AT_BRICKSTONE, status: 'REMOVED', removedAt: '2026-12-22T04:00:00.000Z' }));
    await show();

    expect(labels()).toEqual([]);
  });

  it('shortens a long message until it is opened', async () => {
    api.list.mockReturnValue(pageOf({ ...EVERYWHERE, body: 'word '.repeat(80) }));
    await show();
    const body = () => fixture.nativeElement.querySelector('article p') as HTMLElement;
    expect(body().classList).toContain('line-clamp-3');

    button('Show all of Holiday office hours').click();
    await fixture.whenStable();
    expect(body().classList).not.toContain('line-clamp-3');
  });

  it('offers a retry when the list does not load', async () => {
    api.list.mockReturnValue(throwError(() => ({ status: 0 })));
    await show();
    expect(fixture.nativeElement.textContent).toContain("Can't reach the server");

    api.list.mockReturnValue(pageOf());
    component.load(1);
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain('No notices up right now');
  });
});
