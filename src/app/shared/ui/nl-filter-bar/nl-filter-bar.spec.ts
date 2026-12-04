import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { AuthService } from '../../../core/auth/auth.service';
import { GridQueryService } from '../../../core/kit/grid-query.service';
import type { GridQueryResult } from '../../../core/models/grid-query.types';
import { NlFilterBar } from './nl-filter-bar';

const QUERY = 'why the hourly rate of car in parking pass is 20 per hour?';

const EMPTY: GridQueryResult = {
  grid: 'audit-events',
  filters: {},
  chips: [],
  unresolved: [`nothing in "${QUERY}" narrows this table`],
  source: 'none',
};

describe('NlFilterBar', () => {
  const query = { parse: vi.fn() };
  let fixture: ComponentFixture<NlFilterBar>;

  beforeEach(() => {
    query.parse.mockReturnValue(of(EMPTY));
    TestBed.configureTestingModule({
      imports: [NlFilterBar],
      providers: [
        { provide: AuthService, useValue: { can: () => true } },
        { provide: GridQueryService, useValue: query },
      ],
    });
    fixture = TestBed.createComponent(NlFilterBar);
    fixture.componentRef.setInput('grid', 'audit-events');
    fixture.componentRef.setInput('applied', {});
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
    vi.clearAllMocks();
  });

  const text = () => (fixture.nativeElement.textContent as string).replace(/\s+/g, ' ');

  function search(value: string): void {
    const field = fixture.nativeElement.querySelector('input[name="query"]') as HTMLInputElement;
    field.value = value;
    field.dispatchEvent(new Event('input'));
    fixture.nativeElement.querySelector('form')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
  }

  it('says the list is unchanged once when the result only repeats that', () => {
    search(QUERY);

    const body = text();
    expect(body).toContain('Nothing in that narrows this table, so the list has not changed.');
    expect(body).not.toContain('Not applied.');
    expect(body.match(/narrows this table/gi)).toHaveLength(1);
  });

  it('keeps a specific note and still says the list is unchanged only once', () => {
    query.parse.mockReturnValue(
      of({
        ...EMPTY,
        unresolved: ['No property called Foo', 'nothing in "in Foo" narrows this table'],
      }),
    );
    search('in Foo');

    const body = text();
    expect(body).toContain('Nothing in that narrows this table, so the list has not changed.');
    expect(body).toContain('Not applied. No property called Foo.');
    expect(body.match(/narrows this table/gi)).toHaveLength(1);
  });
});
