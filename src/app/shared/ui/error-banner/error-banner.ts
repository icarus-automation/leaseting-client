import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { PIcon } from '@primeicons/angular/p-icon';
import { Message } from 'primeng/message';

@Component({
  selector: 'app-error-banner',
  imports: [Message, PIcon],
  host: { class: 'block' },
  // Message marks itself polite, which would soften role="alert"; an error is announced at once.
  template: `
    <p-message severity="error" aria-live="assertive">
      <ng-template #container>
        <svg pIcon="exclamation-circle" class="shrink-0 text-destructive" [size]="16" aria-hidden="true"></svg>
        <span class="flex-1">{{ message() }}</span>
        @if (retryable()) {
          <button type="button" class="shrink-0 rounded-[2px] font-medium text-primary hover:underline" (click)="retry.emit()">
            Retry
          </button>
        }
      </ng-template>
    </p-message>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ErrorBanner {
  readonly message = input.required<string>();
  readonly retryable = input(false);
  readonly retry = output<void>();
}
