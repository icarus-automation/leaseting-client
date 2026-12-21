import { ChangeDetectionStrategy, Component } from '@angular/core';
import { Toast } from 'primeng/toast';

/**
 * The app's one toast outlet, in app.html. Callers still send messages through
 * PrimeNG's MessageService. Toasts stack bottom-center, out of the right corner
 * where the Kit badge and Kit's payment pop-in sit. On narrow screens styles.css
 * lifts the stack above them.
 *
 * A message identical to one still on screen is dropped, so a double submit
 * never stacks two of the same confirmation. An action that already confirms
 * itself sends no toast at all. That covers a follow-up dialog, an inline banner
 * and a result view.
 */
@Component({
  selector: 'app-toast',
  imports: [Toast],
  template: `<p-toast position="bottom-center" [preventOpenDuplicates]="true" />`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppToast {}
