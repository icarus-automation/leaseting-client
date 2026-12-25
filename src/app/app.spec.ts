import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { By } from '@angular/platform-browser';
import { ConfirmationService, MessageService } from 'primeng/api';
import { Dialog } from 'primeng/dialog';
import { App } from './app';
import { ConfirmService } from './shared/ui/confirm/confirm.service';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter([]), provideHttpClient(), MessageService, ConfirmationService],
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  /*
   * PrimeNG's own focus on show lands on Cancel, whichever button was asked for.
   * jsdom has no layout, so it never runs here: this checks that it is off.
   */
  it('leaves the focused button of a confirm to ConfirmService', async () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    TestBed.inject(ConfirmService).proceed({
      header: 'Restore unit?',
      message: 'Restore unit 4B?',
      acceptLabel: 'Restore',
      onAccept: () => undefined,
    });
    fixture.detectChanges();
    await fixture.whenStable();

    const dialog = fixture.debugElement.query(By.directive(Dialog)).componentInstance as Dialog;
    expect(dialog.focusOnShow).toBe(false);
  });
});
