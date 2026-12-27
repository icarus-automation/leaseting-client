import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, input, model, output } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';

import type { StaffMaintenanceRequest } from '../../core/models/maintenance-request.types';
import { OpenRequestsService } from '../../core/work-orders/open-requests.service';
import { PropertiesService } from '../properties/services/properties.service';
import { RequestDetailDialog } from './components/request-detail-dialog/request-detail-dialog';
import { MaintenanceRequestsService } from './services/maintenance-requests.service';
import { WorkOrders } from './work-orders';

@Component({ selector: 'app-request-detail-dialog', template: '' })
class RequestDetailDialogStub {
  readonly visible = model(false);
  readonly request = input<StaffMaintenanceRequest | null>(null);
  readonly changed = output<void>();
}

const OPEN_REQUEST: StaffMaintenanceRequest = {
  id: 'req-1',
  title: 'Kitchen sink clogged',
  notes: 'Water drains very slowly since this morning.',
  status: 'OPEN',
  photoUrls: [
    'http://localhost:8000/api/v1/maintenance-requests/req-1/photos/0',
    'http://localhost:8000/api/v1/maintenance-requests/req-1/photos/1',
  ],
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
  resolutionPhotoUrls: [],
  reopenPhotoUrls: [],
  cancelReason: null,
  reopenNote: null,
  cancelledAt: null,
  reopenedAt: null,
  cancelledByResident: false,
  reopenedByResident: false,
  cancelledBy: null,
  reopenedBy: null,
  timeline: [],
  comments: [],
  latestReply: null,
};

describe('WorkOrders', () => {
  const api = { list: vi.fn() };
  const properties = { list: vi.fn() };
  const openRequests = { refresh: vi.fn() };
  let fixture: ComponentFixture<WorkOrders>;
  let component: WorkOrders;

  beforeEach(async () => {
    api.list.mockReturnValue(
      of({ data: [OPEN_REQUEST], meta: { total: 1, page: 1, limit: 20, lastPage: 1 } }),
    );
    properties.list.mockReturnValue(of({ data: [], meta: { total: 0, page: 1, limit: 50, lastPage: 1 } }));

    await TestBed.configureTestingModule({
      imports: [WorkOrders],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: MaintenanceRequestsService, useValue: api },
        { provide: PropertiesService, useValue: properties },
        { provide: OpenRequestsService, useValue: openRequests },
      ],
    })
      .overrideComponent(WorkOrders, {
        remove: { imports: [RequestDetailDialog] },
        add: { imports: [RequestDetailDialogStub] },
      })
      .compileComponents();

    fixture = TestBed.createComponent(WorkOrders);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  afterEach(() => {
    fixture.destroy();
    vi.clearAllMocks();
  });

  /** Row titles are native buttons; the queue tabs only carry the role. */
  function button(label: string): HTMLElement | undefined {
    const buttons: HTMLElement[] = [...fixture.nativeElement.querySelectorAll('button, [role="button"]')];
    return buttons.find((element) => element.textContent?.trim() === label);
  }

  it('opens on the Open queue without counts on the tabs', () => {
    expect(api.list).toHaveBeenCalledWith({ page: 1, limit: 20, status: 'OPEN' });
    expect(button('Open')).toBeTruthy();
    expect(button('In progress')).toBeTruthy();
    expect(button('Resolved')).toBeTruthy();
    expect(button('All')).toBeTruthy();
  });

  it('shows title, tenant, unit, property, submitted time, status, and photo count per row', () => {
    const row: HTMLElement = fixture.nativeElement.querySelector('tbody tr');
    const text = row.textContent ?? '';
    expect(text).toContain('Kitchen sink clogged');
    expect(text).toContain('Ace Gabriel Pasiliao');
    expect(text).toContain('106');
    expect(text).toContain('Brickstone Boarding House');
    expect(text).toContain('Sep 15, 2026');
    expect(text).toContain('Open');
    expect(text).toContain('2 photos');
  });

  it('marks a request whose latest reply is from the tenant', async () => {
    const at = '2026-09-16T01:00:00.000Z';
    const answered = { ...OPEN_REQUEST, id: 'req-2', latestReply: { at, byResident: false } };
    const waiting = { ...OPEN_REQUEST, id: 'req-3', latestReply: { at, byResident: true } };
    api.list.mockReturnValue(
      of({ data: [OPEN_REQUEST, answered, waiting], meta: { total: 3, page: 1, limit: 20, lastPage: 1 } }),
    );
    button('All')!.click();
    await fixture.whenStable();

    const rows = [...fixture.nativeElement.querySelectorAll('tbody tr')] as HTMLElement[];
    expect(rows.map((row) => row.textContent?.includes('Tenant replied'))).toEqual([false, false, true]);
  });

  it('asks the API for every status on All, and for one status on its tab', async () => {
    button('All')!.click();
    await fixture.whenStable();
    expect(api.list).toHaveBeenLastCalledWith({ page: 1, limit: 20, status: undefined });

    button('In progress')!.click();
    await fixture.whenStable();
    expect(api.list).toHaveBeenLastCalledWith({ page: 1, limit: 20, status: 'IN_PROGRESS' });
  });

  it('lists cancelled requests on their own tab and says when there are none', async () => {
    api.list.mockReturnValue(of({ data: [], meta: { total: 0, page: 1, limit: 20, lastPage: 1 } }));
    button('Cancelled')!.click();
    await fixture.whenStable();

    expect(api.list).toHaveBeenLastCalledWith({ page: 1, limit: 20, status: 'CANCELLED' });
    expect(fixture.nativeElement.textContent).toContain('No cancelled requests');
  });

  it('badges a cancelled request, and marks one that came back', async () => {
    api.list.mockReturnValue(
      of({
        data: [
          { ...OPEN_REQUEST, id: 'req-2', status: 'CANCELLED', cancelReason: 'Duplicate' },
          { ...OPEN_REQUEST, id: 'req-3', reopenedAt: '2026-09-16T07:16:19.832Z' },
        ],
        meta: { total: 2, page: 1, limit: 20, lastPage: 1 },
      }),
    );
    component.refresh();
    await fixture.whenStable();

    const rows: HTMLElement[] = [...fixture.nativeElement.querySelectorAll('tbody tr')];
    expect(rows[0].textContent).toContain('Cancelled');
    expect(rows[0].textContent).not.toContain('Reopened');
    expect(rows[1].textContent).toContain('Reopened');
  });

  it('opens the detail from the request title', async () => {
    button('Kitchen sink clogged')!.click();
    await fixture.whenStable();

    expect(component.detailVisible()).toBe(true);
    expect(component.detailRequest()?.id).toBe('req-1');
  });

  it('scopes the list to one property', async () => {
    component.onPropertyChange('prop-1');
    await fixture.whenStable();

    expect(api.list).toHaveBeenLastCalledWith({
      page: 1,
      limit: 20,
      status: 'OPEN',
      propertyId: 'prop-1',
    });
  });

  it('searches from page 1 with the tab kept, and says when nothing matches', async () => {
    api.list.mockReturnValue(of({ data: [], meta: { total: 0, page: 1, limit: 20, lastPage: 1 } }));
    const search: HTMLInputElement = fixture.nativeElement.querySelector('#filter-maintenance-requests-q');
    search.value = 'sink 106';
    search.dispatchEvent(new Event('input'));
    search.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    await fixture.whenStable();

    expect(api.list).toHaveBeenLastCalledWith({ page: 1, limit: 20, status: 'OPEN', q: 'sink 106' });
    expect(fixture.nativeElement.textContent).toContain('No requests match');

    button('Clear filters')!.click();
    await fixture.whenStable();
    expect(api.list).toHaveBeenLastCalledWith({ page: 1, limit: 20, status: 'OPEN' });
    expect(search.value).toBe('');
  });

  it('reloads the list and sidebar badge in place after a request moves', async () => {
    api.list.mockReturnValue(of({ data: [], meta: { total: 0, page: 1, limit: 20, lastPage: 1 } }));
    openRequests.refresh.mockClear();

    component.onRequestChanged();
    await fixture.whenStable();

    expect(button('Open')).toBeTruthy();
    expect(fixture.nativeElement.textContent).toContain('No open requests');
    expect(openRequests.refresh).toHaveBeenCalledTimes(1);
  });

  it('steps back a page when the last row on a later page moved away', async () => {
    api.list
      .mockReturnValueOnce(of({ data: [], meta: { total: 20, page: 2, limit: 20, lastPage: 1 } }))
      .mockReturnValueOnce(of({ data: [OPEN_REQUEST], meta: { total: 20, page: 1, limit: 20, lastPage: 1 } }));

    component.load(2, { quiet: true });
    await fixture.whenStable();

    expect(api.list).toHaveBeenLastCalledWith({ page: 1, limit: 20, status: 'OPEN' });
    expect(component.meta()?.page).toBe(1);
  });
});
