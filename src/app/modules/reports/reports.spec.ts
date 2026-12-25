import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { AuthService } from '../../core/auth/auth.service';
import { Reports } from './reports';

describe('Reports search', () => {
  let fixture: ComponentFixture<Reports>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Reports],
      providers: [provideRouter([]), { provide: AuthService, useValue: { can: () => true } }],
    }).compileComponents();
    fixture = TestBed.createComponent(Reports);
    await fixture.whenStable();
  });

  async function search(query: string): Promise<string[]> {
    const input = (fixture.nativeElement as HTMLElement).querySelector('input')!;
    input.value = query;
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    return fixture.componentInstance.groups().flatMap((group) => group.entries.map((entry) => entry.title));
  }

  it('finds a report by a misspelled title or keyword', async () => {
    expect(await search('delinquancy')).toContain('Delinquency');
    expect(await search('statment')).toContain('Owner Statement');
    expect(await search('renroll')).toEqual(['Rent Roll']);
  });

  it('shows only what matches as typed when something does', async () => {
    expect(await search('rent roll')).toEqual(['Rent Roll']);
    expect(await search('zzzz')).toEqual([]);
    expect(await search('')).toHaveLength(fixture.componentInstance.totalCount());
  });
});
