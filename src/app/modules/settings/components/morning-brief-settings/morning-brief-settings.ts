import { HttpErrorResponse, HttpStatusCode } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MessageService } from 'primeng/api';
import { Select } from 'primeng/select';
import { ToggleSwitch } from 'primeng/toggleswitch';

import { AuthService } from '../../../../core/auth/auth.service';
import { apiErrorMessage } from '../../../../core/models/api.types';
import { MorningBriefService } from '../../../../core/morning-brief/morning-brief.service';
import type { MorningBriefSettings as BriefSettings } from '../../../../core/morning-brief/morning-brief.types';
import { Button } from '../../../../shared/ui/button/button';
import { ErrorBanner } from '../../../../shared/ui/error-banner/error-banner';
import { Skeleton } from '../../../../shared/ui/skeleton/skeleton';

/** "HH:mm" on a 24-hour clock, as the API stores it. */
const SEND_TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

type SettingsState =
  | { kind: 'loading' }
  | { kind: 'hidden' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; saved: BriefSettings };

/** Every IANA zone this browser knows, with the saved one kept even if it doesn't. */
function timeZoneOptions(current: string): { label: string; value: string }[] {
  const zones = Intl.supportedValuesOf('timeZone');
  const all = zones.includes(current) ? zones : [current, ...zones];
  return all.map((zone) => ({ label: zone.replaceAll('_', ' '), value: zone }));
}

/**
 * Turns Kit's morning brief on or off and sets when it is ready each day. A new
 * time counts from the scheduler's next 15-minute check, so it applies today.
 */
@Component({
  selector: 'app-morning-brief-settings',
  imports: [Button, FormsModule, Select, ToggleSwitch, ErrorBanner, Skeleton],
  templateUrl: './morning-brief-settings.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MorningBriefSettings {
  private readonly briefsApi = inject(MorningBriefService);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);

  readonly canEdit = computed(() => this.auth.can('organization:update'));
  readonly state = signal<SettingsState>({ kind: 'loading' });
  readonly saving = signal(false);
  readonly saveError = signal<string | null>(null);

  readonly enabled = signal(true);
  readonly sendTime = signal('06:00');
  readonly timeZone = signal('Asia/Manila');
  readonly timeZones = computed(() => timeZoneOptions(this.timeZone()));

  readonly timeValid = computed(() => SEND_TIME_PATTERN.test(this.sendTime()));
  readonly dirty = computed(() => {
    const current = this.state();
    if (current.kind !== 'ready') return false;
    const { saved } = current;
    return saved.enabled !== this.enabled() || saved.sendTime !== this.sendTime() || saved.timeZone !== this.timeZone();
  });

  constructor() {
    this.load();
  }

  load(): void {
    this.state.set({ kind: 'loading' });
    this.briefsApi
      .settings()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (settings) => this.settle(settings),
        error: (error: unknown) => {
          // An API without briefs yet: the page carries on without this card.
          if (error instanceof HttpErrorResponse && error.status === HttpStatusCode.NotFound) {
            this.state.set({ kind: 'hidden' });
            return;
          }
          this.state.set({ kind: 'error', message: apiErrorMessage(error, "Couldn't load the morning brief settings.") });
        },
      });
  }

  setTime(value: string): void {
    // Some browsers report seconds once a user types them.
    this.sendTime.set(value.slice(0, 5));
  }

  save(): void {
    if (!this.canEdit() || this.saving() || !this.dirty()) return;
    if (!this.timeValid()) {
      this.saveError.set('Pick a time, such as 6:00 AM.');
      return;
    }
    this.saving.set(true);
    this.saveError.set(null);
    this.briefsApi
      .updateSettings({ enabled: this.enabled(), sendTime: this.sendTime(), timeZone: this.timeZone() })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (settings) => {
          this.saving.set(false);
          this.settle(settings);
          this.toast.add({ severity: 'success', summary: 'Morning brief saved' });
        },
        error: (error: unknown) => {
          this.saving.set(false);
          this.saveError.set(apiErrorMessage(error, "Couldn't save the morning brief settings."));
        },
      });
  }

  private settle(settings: BriefSettings): void {
    this.state.set({ kind: 'ready', saved: settings });
    this.enabled.set(settings.enabled);
    this.sendTime.set(settings.sendTime);
    this.timeZone.set(settings.timeZone);
    this.saveError.set(null);
  }
}
