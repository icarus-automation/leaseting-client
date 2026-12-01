import { Component, input, model } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { MessageService } from 'primeng/api';
import { Subject, of, throwError } from 'rxjs';

import { AuthService } from '../../../../core/auth/auth.service';
import type { StaffMaintenanceRequest } from '../../../../core/models/maintenance-request.types';
import { FormDialog } from '../../../../shared/ui/form-dialog/form-dialog';
import { MaintenanceRequestsService } from '../../services/maintenance-requests.service';
import { withLifecycleDefaults } from '../../utils/maintenance-request.util';
import { RequestPhotos } from '../request-photos/request-photos';
import { RequestTimeline } from '../request-timeline/request-timeline';
import { RequestDetailDialog } from './request-detail-dialog';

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
    return undefined;
  }
}

@Component({ selector: 'app-request-photos', template: '{{ urls().join() }}' })
class RequestPhotosStub {
  readonly urls = input<string[]>([]);
  readonly title = input('');
}


function maintenanceRequest(overrides: Partial<StaffMaintenanceRequest> = {}): StaffMaintenanceRequest {
  return withLifecycleDefaults({
    id: 'req-1',
    title: 'Kitchen sink clogged',
    notes: 'Water drains very slowly since this morning.',
    status: 'OPEN',
    photoUrls: [],
    resolveNote: null,
    startedAt: null,
    resolvedAt: null,
    createdAt: '2026-09-15T07:16:19.832Z',
    updatedAt: '2026-09-15T07:16:19.832Z',
    leaseId: 'lease-1',
    resident: { id: 'resident-1', firstName: 'Ace Gabriel', lastName: 'Pasiliao' },
    unit: { id: 'unit-1', unitNo: '106', property: { id: 'prop-1', name: 'Brickstone Boarding House' } },
    startedBy: null,
    resolvedBy: null,
    ...overrides,
  });
}

function conflict(message: string): HttpErrorResponse {
  return new HttpErrorResponse({
    status: 409,
    error: { statusCode: 409, message, error: 'Conflict', path: '/api/v1/maintenance-requests', timestamp: '' },
  });
}

describe('RequestDetailDialog', () => {
  const api = { get: vi.fn(), start: vi.fn(), resolve: vi.fn(), cancel: vi.fn(), reopen: vi.fn() };
  let canHandle = true;
  const auth = { can: (code: string) => code === 'maintenance_requests:manage' && canHandle };
  let fixture: ComponentFixture<RequestDetailDialog>;
  let component: RequestDetailDialog;
  let toast: MessageService;
  let changed: number;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RequestDetailDialog],
      providers: [
        MessageService,
        { provide: MaintenanceRequestsService, useValue: api },
        { provide: AuthService, useValue: auth },
      ],
    })
      .overrideComponent(RequestDetailDialog, {
        remove: { imports: [FormDialog, RequestPhotos] },
        add: { imports: [FormDialogStub, RequestPhotosStub] },
      })
      .overrideComponent(RequestTimeline, {
        remove: { imports: [RequestPhotos] },
        add: { imports: [RequestPhotosStub] },
      })
      .compileComponents();

    toast = TestBed.inject(MessageService);
    vi.spyOn(toast, 'add');
    fixture = TestBed.createComponent(RequestDetailDialog);
    component = fixture.componentInstance;
    changed = 0;
    component.changed.subscribe(() => changed++);
  });

  afterEach(() => {
    fixture.destroy();
    vi.clearAllMocks();
    canHandle = true;
  });

  async function open(row: StaffMaintenanceRequest, fresh: StaffMaintenanceRequest = row): Promise<void> {
    api.get.mockReturnValue(of(fresh));
    fixture.componentRef.setInput('request', row);
    fixture.componentRef.setInput('visible', true);
    await fixture.whenStable();
  }

  function button(label: string): HTMLButtonElement | undefined {
    const buttons: HTMLButtonElement[] = [...fixture.nativeElement.querySelectorAll('button')];
    return buttons.find((element) => element.textContent?.trim() === label);
  }

  function noteField(): HTMLTextAreaElement | null {
    return fixture.nativeElement.querySelector('#resolve-note') as HTMLTextAreaElement | null;
  }

  it('shows the request and offers Start while it is Open', async () => {
    await open(maintenanceRequest());

    const text: string = fixture.nativeElement.textContent;
    expect(api.get).toHaveBeenCalledWith('req-1');
    expect(text).toContain('Water drains very slowly since this morning.');
    expect(text).toContain('Ace Gabriel Pasiliao');
    expect(text).toContain('106');
    expect(text).toContain('Brickstone Boarding House');
    expect(button('Start')).toBeTruthy();
    expect(button('Resolve')).toBeUndefined();
  });

  it('starts an Open request, tells the queue, and closes', async () => {
    await open(maintenanceRequest());
    api.start.mockReturnValue(
      of(maintenanceRequest({ status: 'IN_PROGRESS', startedAt: '2026-09-15T07:16:20.850Z' })),
    );

    button('Start')!.click();
    await fixture.whenStable();

    expect(api.start).toHaveBeenCalledWith('req-1');
    expect(changed).toBe(1);
    expect(component.visible()).toBe(false);
    expect(toast.add).toHaveBeenCalledWith(expect.objectContaining({ summary: 'Request started' }));
  });

  it('on a 409 shows the API message and the request as it stands now', async () => {
    await open(maintenanceRequest());
    api.start.mockReturnValue(throwError(() => conflict('This request is already in progress.')));
    api.get.mockReturnValue(of(maintenanceRequest({ status: 'IN_PROGRESS' })));

    button('Start')!.click();
    await fixture.whenStable();

    expect(fixture.nativeElement.textContent).toContain('This request is already in progress.');
    expect(component.current()?.status).toBe('IN_PROGRESS');
    expect(button('Start')).toBeUndefined();
    expect(button('Resolve')).toBeTruthy();
    expect(changed).toBe(1);
    expect(component.visible()).toBe(true);
  });

  it('shows the optional tenant note inline on an In progress request', async () => {
    await open(maintenanceRequest({ status: 'IN_PROGRESS' }));

    expect(noteField()).toBeTruthy();
    expect(noteField()!.maxLength).toBe(500);
    expect(fixture.nativeElement.textContent).toContain('Note for the tenant (optional)');
    expect(fixture.nativeElement.textContent).toContain(
      'The tenant sees this in Residence Care. 500 characters left.',
    );
    expect(fixture.nativeElement.querySelector('app-resolve-request-dialog')).toBeNull();
  });

  it('resolves an In progress request with the inline note and closes', async () => {
    await open(maintenanceRequest({ status: 'IN_PROGRESS' }));
    api.resolve.mockReturnValue(
      of(maintenanceRequest({ status: 'RESOLVED', resolveNote: 'Cleared the trap under the sink.' })),
    );
    noteField()!.value = '  Cleared the trap under the sink.  ';
    noteField()!.dispatchEvent(new Event('input'));

    button('Resolve')!.click();
    await fixture.whenStable();

    expect(api.resolve).toHaveBeenCalledWith('req-1', 'Cleared the trap under the sink.', []);
    expect(component.visible()).toBe(false);
    expect(changed).toBe(1);
    expect(toast.add).toHaveBeenCalledWith(expect.objectContaining({ summary: 'Request resolved' }));
  });

  it('keeps the inline note and shows the reason when Resolve fails without a conflict', async () => {
    await open(maintenanceRequest({ status: 'IN_PROGRESS' }));
    component.resolveForm.controls.resolveNote.setValue('Cleared the trap under the sink.');
    api.resolve.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 0 })));

    component.resolve();
    await fixture.whenStable();

    expect(component.error()).toContain("Can't reach the server");
    expect(component.resolveForm.controls.resolveNote.value).toBe('Cleared the trap under the sink.');
    expect(component.visible()).toBe(true);
    expect(changed).toBe(0);
  });

  it('shows the current request after a 409 from Resolve', async () => {
    await open(maintenanceRequest({ status: 'IN_PROGRESS' }));
    api.resolve.mockReturnValue(throwError(() => conflict('This request is already resolved.')));
    api.get.mockReturnValue(of(maintenanceRequest({ status: 'RESOLVED' })));

    component.resolve();
    await fixture.whenStable();

    expect(component.error()).toBe('This request is already resolved.');
    expect(component.current()?.status).toBe('RESOLVED');
    expect(button('Resolve')).toBeUndefined();
  });

  it('offers only Reopen once resolved and shows who did what', async () => {
    await open(
      maintenanceRequest({
        status: 'RESOLVED',
        startedAt: '2026-09-15T07:16:20.850Z',
        resolvedAt: '2026-09-15T07:16:20.932Z',
        resolveNote: 'Cleared the trap under the sink.',
        startedBy: { id: 'user-1', name: 'Leaseting Admin' },
        resolvedBy: { id: 'user-1', name: 'Leaseting Admin' },
      }),
    );

    const text: string = fixture.nativeElement.textContent;
    expect(button('Start')).toBeUndefined();
    expect(button('Resolve')).toBeUndefined();
    expect(button('Reopen')).toBeTruthy();
    expect(button('Cancel request')).toBeUndefined();
    expect(text).toContain('Started by Leaseting Admin');
    expect(text).toContain('Resolved by Leaseting Admin');
    expect(text).toContain('Cleared the trap under the sink.');
  });

  it('drops a background read still in flight when Start goes out', async () => {
    const slowRead = new Subject<StaffMaintenanceRequest>();
    api.get.mockReturnValue(slowRead.asObservable());
    fixture.componentRef.setInput('request', maintenanceRequest());
    fixture.componentRef.setInput('visible', true);
    await fixture.whenStable();
    api.start.mockReturnValue(of(maintenanceRequest({ status: 'IN_PROGRESS' })));

    button('Start')!.click();
    slowRead.next(maintenanceRequest({ status: 'OPEN' }));
    await fixture.whenStable();

    expect(slowRead.observed).toBe(false);
    expect(component.current()?.status).toBe('IN_PROGRESS');
    expect(changed).toBe(1);
  });

  it('tells the queue when the fresh read shows someone else already moved it', async () => {
    await open(maintenanceRequest(), maintenanceRequest({ status: 'IN_PROGRESS' }));

    expect(changed).toBe(1);
    expect(button('Resolve')).toBeTruthy();
  });

  it('shows a viewer the request without Start or Resolve', async () => {
    canHandle = false;
    await open(maintenanceRequest({ status: 'OPEN' }));

    expect(component.action()).toBeNull();
    expect(button('Cancel request')).toBeUndefined();
    expect(button('Start')).toBeUndefined();
    expect(button('Resolve')).toBeUndefined();
  });

  function typePanelNote(value: string): void {
    const field = fixture.nativeElement.querySelector('#request-panel-note') as HTMLTextAreaElement;
    field.value = value;
    field.dispatchEvent(new Event('input'));
  }

  it('recommends a completion photo on Resolve and sends the ones attached', async () => {
    await open(maintenanceRequest({ status: 'IN_PROGRESS' }));
    expect(fixture.nativeElement.textContent).toContain('Recommended: attach a photo of the completed fix.');

    const fix = new File(['a'], 'fix.jpg', { type: 'image/jpeg' });
    component.resolvePhotos.set([fix]);
    api.resolve.mockReturnValue(of(maintenanceRequest({ status: 'RESOLVED' })));
    await fixture.whenStable();
    expect(component.dirty()).toBe(true);

    button('Resolve')!.click();
    await fixture.whenStable();

    expect(api.resolve).toHaveBeenCalledWith('req-1', '', [fix]);
    expect(component.visible()).toBe(false);
  });

  it('shows before and after photos side by side', async () => {
    await open(
      maintenanceRequest({ status: 'RESOLVED', photoUrls: ['/before.jpg'], resolutionPhotoUrls: ['/after.jpg'] }),
    );

    const headings = [...fixture.nativeElement.querySelectorAll('h3')].map((h: HTMLElement) => h.textContent?.trim());
    expect(headings).toContain('Before (1)');
    expect(headings).toContain('After (1)');
    expect(fixture.nativeElement.textContent).toContain('/after.jpg');
  });

  it.each(['OPEN', 'IN_PROGRESS'] as const)('cancels a request that is %s, once there is a reason', async (status) => {
    await open(maintenanceRequest({ status }));
    button('Cancel request')!.click();
    await fixture.whenStable();
    expect(button('Start')).toBeUndefined();
    expect(button('Resolve')).toBeUndefined();

    typePanelNote('   ');
    button('Cancel request')!.click();
    await fixture.whenStable();
    expect(api.cancel).not.toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).toContain('Give a reason for cancelling.');

    api.cancel.mockReturnValue(of(maintenanceRequest({ status: 'CANCELLED' })));
    typePanelNote(' Duplicate request. ');
    button('Cancel request')!.click();
    await fixture.whenStable();

    expect(api.cancel).toHaveBeenCalledWith('req-1', 'Duplicate request.');
    expect(changed).toBe(1);
    expect(component.visible()).toBe(false);
    expect(toast.add).toHaveBeenCalledWith(expect.objectContaining({ summary: 'Request cancelled' }));
  });

  it('goes back from the cancel panel without keeping what was typed', async () => {
    await open(maintenanceRequest());
    button('Cancel request')!.click();
    await fixture.whenStable();
    typePanelNote('Never mind');
    button('Back')!.click();
    await fixture.whenStable();

    expect(button('Start')).toBeTruthy();
    expect(component.panelForm.controls.note.value).toBe('');
    expect(component.dirty()).toBe(false);
  });

  it('reopens a resolved request with a required note and optional photos', async () => {
    await open(maintenanceRequest({ status: 'RESOLVED' }));
    button('Reopen')!.click();
    await fixture.whenStable();

    button('Reopen request')!.click();
    await fixture.whenStable();
    expect(api.reopen).not.toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).toContain('Say what still needs fixing.');

    const drip = new File(['a'], 'drip.jpg', { type: 'image/jpeg' });
    component.reopenPhotos.set([drip]);
    api.reopen.mockReturnValue(of(maintenanceRequest({ status: 'OPEN', reopenedAt: '2026-09-16T01:00:00.000Z' })));
    typePanelNote('Still draining slowly.');
    button('Reopen request')!.click();
    await fixture.whenStable();

    expect(api.reopen).toHaveBeenCalledWith('req-1', 'Still draining slowly.', [drip]);
    expect(toast.add).toHaveBeenCalledWith(expect.objectContaining({ summary: 'Request reopened' }));
  });

  it('closes the panel when a conflict shows the request has moved on', async () => {
    await open(maintenanceRequest());
    button('Cancel request')!.click();
    await fixture.whenStable();
    typePanelNote('Duplicate');
    api.cancel.mockReturnValue(throwError(() => conflict('This request is already cancelled.')));
    api.get.mockReturnValue(of(maintenanceRequest({ status: 'CANCELLED', cancelReason: 'Duplicate' })));

    button('Cancel request')!.click();
    await fixture.whenStable();

    expect(fixture.nativeElement.textContent).toContain('This request is already cancelled.');
    expect(fixture.nativeElement.querySelector('#request-panel-form')).toBeNull();
    expect(button('Cancel request')).toBeUndefined();
  });

  it('shows a cancelled request with its reason and no further step', async () => {
    await open(
      maintenanceRequest({
        status: 'CANCELLED',
        cancelReason: 'Duplicate request.',
        timeline: [
          {
            type: 'CANCELLED',
            at: '2026-09-15T08:00:00.000Z',
            by: { id: 'user-1', name: 'Leaseting Admin' },
            byResident: false,
            note: 'Duplicate request.',
            photoUrls: [],
          },
        ],
      }),
    );

    const text: string = fixture.nativeElement.textContent;
    expect(text).toContain('Cancelled by Leaseting Admin');
    expect(text).toContain('Duplicate request.');
    for (const label of ['Start', 'Resolve', 'Reopen', 'Cancel request']) expect(button(label)).toBeUndefined();
  });
});
