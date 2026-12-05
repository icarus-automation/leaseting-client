import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom, of } from 'rxjs';

import { API_BASE_URL } from '../../../core/config/api';
import type { PropertyListItem } from '../../../core/models/property.types';
import { destinationFixture } from '../../../shared/utils/payment-destination.fixture';
import { PropertiesService } from '../../properties/services/properties.service';
import { PaymentDestinationsService } from '../../settings/services/payment-destinations.service';
import { ParkingPassesService } from './parking-passes.service';

const LOOKUP = `${API_BASE_URL}/parking-passes`;

describe('ParkingPassesService sell lookups', () => {
  const propertiesApi = { listAll: vi.fn() };
  const destinationsApi = { list: vi.fn() };
  let service: ParkingPassesService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: PropertiesService, useValue: propertiesApi },
        { provide: PaymentDestinationsService, useValue: destinationsApi },
      ],
    });
    service = TestBed.inject(ParkingPassesService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    vi.clearAllMocks();
  });

  it('reads the properties and destinations a seller can use from the pass lookups', async () => {
    const properties = firstValueFrom(service.sellProperties());
    http.expectOne(`${LOOKUP}/sell-properties`).flush([{ id: 'p-1', name: 'Brickstone' }]);
    expect(await properties).toEqual([{ id: 'p-1', name: 'Brickstone' }]);

    const destinations = firstValueFrom(service.sellDestinations());
    http.expectOne(`${LOOKUP}/sell-destinations`).flush([]);
    expect(await destinations).toEqual([]);
    expect(propertiesApi.listAll).not.toHaveBeenCalled();
    expect(destinationsApi.list).not.toHaveBeenCalled();
  });

  it('falls back to the full lists on an API from before the lookups', async () => {
    propertiesApi.listAll.mockReturnValue(of([{ id: 'p-1', name: 'Brickstone', city: 'Makati' } as PropertyListItem]));
    destinationsApi.list.mockReturnValue(
      of([destinationFixture({ id: 'on' }), destinationFixture({ id: 'off', isEnabled: false })]),
    );

    const properties = firstValueFrom(service.sellProperties());
    http.expectOne(`${LOOKUP}/sell-properties`).flush({ message: 'Validation failed (uuid is expected)' }, { status: 400, statusText: 'Bad Request' });
    expect(await properties).toEqual([{ id: 'p-1', name: 'Brickstone' }]);

    const destinations = firstValueFrom(service.sellDestinations());
    http.expectOne(`${LOOKUP}/sell-destinations`).flush(null, { status: 404, statusText: 'Not Found' });
    expect((await destinations).map((row) => [row.id, row.maskedNumber])).toEqual([['on', '•••• 7907']]);
  });

  it('passes a refusal through rather than trying the wider lists', async () => {
    const properties = firstValueFrom(service.sellProperties());
    http.expectOne(`${LOOKUP}/sell-properties`).flush({ message: 'Insufficient permissions' }, { status: 403, statusText: 'Forbidden' });

    await expect(properties).rejects.toMatchObject({ status: 403 });
    expect(propertiesApi.listAll).not.toHaveBeenCalled();
  });
});
