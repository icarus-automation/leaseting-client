import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  model,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MessageService } from 'primeng/api';
import type { Observable, Subscription } from 'rxjs';

import { AuthService } from '../../../../core/auth/auth.service';
import { apiErrorMessage } from '../../../../core/models/api.types';
import type { StaffMaintenanceRequest } from '../../../../core/models/maintenance-request.types';
import { createFormErrors } from '../../../../shared/forms/form-errors';
import { Button } from '../../../../shared/ui/button/button';
import { ErrorBanner } from '../../../../shared/ui/error-banner/error-banner';
import { FormDialog } from '../../../../shared/ui/form-dialog/form-dialog';
import { StatusBadge } from '../../../../shared/ui/status-badge/status-badge';
import { MaintenanceRequestsService } from '../../services/maintenance-requests.service';
import {
  REQUEST_NOTE_MAX,
  afterHeading,
  canCancelRequest,
  canReopenRequest,
  nextRequestAction,
  requestResidentName,
  requestStatusBadge,
  requestUnitLabel,
  threadRows,
} from '../../utils/maintenance-request.util';
import { PhotoAttachments } from '../photo-attachments/photo-attachments';
import { RequestComposer } from '../request-composer/request-composer';
import { RequestPhotos } from '../request-photos/request-photos';
import { RequestTimeline } from '../request-timeline/request-timeline';

/** Moves that need words first, so they open their own panel. */
type Panel = 'cancel' | 'reopen';

interface Outcome {
  summary: string;
  detail: (request: StaffMaintenanceRequest) => string;
  failure: string;
}

const PANEL_COPY: Record<Panel, { label: string; required: string; tooLong: string }> = {
  cancel: {
    label: 'Reason for cancelling',
    required: 'Give a reason for cancelling.',
    tooLong: `Keep the reason to ${REQUEST_NOTE_MAX} characters.`,
  },
  reopen: {
    label: 'What still needs fixing',
    required: 'Say what still needs fixing.',
    tooLong: `Keep the note to ${REQUEST_NOTE_MAX} characters.`,
  },
};

@Component({
  selector: 'app-request-detail-dialog',
  imports: [
    Button,
    DatePipe,
    ReactiveFormsModule,
    ErrorBanner,
    FormDialog,
    StatusBadge,
    PhotoAttachments,
    RequestComposer,
    RequestPhotos,
    RequestTimeline,
  ],
  templateUrl: './request-detail-dialog.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RequestDetailDialog {
  private readonly requests = inject(MaintenanceRequestsService);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly fb = inject(FormBuilder);

  readonly visible = model.required<boolean>();
  readonly request = input<StaffMaintenanceRequest | null>(null);
  readonly changed = output<void>();

  readonly current = linkedSignal(() => this.request());
  readonly error = signal<string | null>(null);
  readonly busy = signal(false);
  readonly noteMax = REQUEST_NOTE_MAX;
  readonly noteTooLong = `Keep the note to ${REQUEST_NOTE_MAX} characters.`;

  readonly resolveForm = this.fb.nonNullable.group({
    resolveNote: ['', Validators.maxLength(REQUEST_NOTE_MAX)],
  });
  readonly resolveFormErrors = createFormErrors(this.resolveForm);
  readonly resolvePhotos = signal<File[]>([]);

  readonly panelForm = this.fb.nonNullable.group({
    // Spaces alone are not a reason.
    note: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(REQUEST_NOTE_MAX)]],
  });
  readonly panelFormErrors = createFormErrors(this.panelForm);
  readonly reopenPhotos = signal<File[]>([]);
  private readonly openPanel = signal<Panel | null>(null);

  private readonly resolveNote = toSignal(this.resolveForm.controls.resolveNote.valueChanges, {
    initialValue: '',
  });
  private readonly panelNote = toSignal(this.panelForm.controls.note.valueChanges, { initialValue: '' });
  readonly remainingNoteCharacters = computed(() => Math.max(0, REQUEST_NOTE_MAX - this.resolveNote().length));
  readonly remainingPanelCharacters = computed(() => Math.max(0, REQUEST_NOTE_MAX - this.panelNote().length));

  private readonly composer = viewChild(RequestComposer);
  private readonly panelField = viewChild<ElementRef<HTMLTextAreaElement>>('panelField');

  private readonly canManage = computed(() => this.auth.can('maintenance_requests:manage'));
  readonly badge = computed(() => {
    const request = this.current();
    return request ? requestStatusBadge(request.status) : null;
  });
  readonly canCancel = computed(() => {
    const request = this.current();
    return request !== null && this.canManage() && canCancelRequest(request.status);
  });
  readonly canReopen = computed(() => {
    const request = this.current();
    return request !== null && this.canManage() && canReopenRequest(request.status);
  });
  /** A panel closes itself once the request no longer allows its move. */
  readonly panel = computed<Panel | null>(() => {
    const panel = this.openPanel();
    if (panel === 'cancel') return this.canCancel() ? panel : null;
    if (panel === 'reopen') return this.canReopen() ? panel : null;
    return null;
  });
  readonly panelCopy = computed(() => {
    const panel = this.panel();
    return panel ? PANEL_COPY[panel] : null;
  });
  readonly panelError = computed(() => {
    const copy = this.panelCopy();
    if (!copy) return null;
    return this.panelFormErrors.fieldError('note', {
      required: copy.required,
      pattern: copy.required,
      maxlength: copy.tooLong,
    });
  });
  readonly action = computed(() => {
    const request = this.current();
    return request && this.canManage() ? nextRequestAction(request.status) : null;
  });
  readonly residentName = computed(() => {
    const request = this.current();
    return request ? requestResidentName(request) : '';
  });
  readonly unitLabel = computed(() => {
    const request = this.current();
    return request ? requestUnitLabel(request) : null;
  });
  readonly afterHeading = computed(() => {
    const request = this.current();
    return request ? afterHeading(request) : '';
  });
  readonly hasActivity = computed(() => {
    const request = this.current();
    return request !== null && threadRows(request).length > 0;
  });
  /** `comments` is null until the opened request loads, and stays null on an API that has none yet. */
  readonly canComment = computed(() => this.canManage() && !!this.current()?.comments);
  private readonly hasDraft = computed(() => this.composer()?.hasDraft() ?? false);
  readonly dirty = computed(() => {
    if (this.hasDraft()) return true;
    if (this.panel()) return this.panelFormErrors.dirty() || this.reopenPhotos().length > 0;
    return this.action() === 'resolve' && (this.resolveFormErrors.dirty() || this.resolvePhotos().length > 0);
  });

  private refreshSubscription: Subscription | null = null;

  constructor() {
    effect(() => {
      if (!this.visible()) return;
      const id = this.request()?.id;
      if (!id) return;
      untracked(() => {
        this.error.set(null);
        this.resolveForm.reset({ resolveNote: '' });
        this.resolveFormErrors.reset();
        this.resolvePhotos.set([]);
        this.closePanel();
        this.composer()?.reset();
        this.refresh(id);
      });
    });
  }

  showPanel(panel: Panel): void {
    this.error.set(null);
    this.openPanel.set(panel);
    afterNextRender(() => this.panelField()?.nativeElement.focus(), { injector: this.injector });
  }

  closePanel(): void {
    this.openPanel.set(null);
    this.error.set(null);
    this.panelForm.reset({ note: '' });
    this.panelFormErrors.reset();
    this.reopenPhotos.set([]);
  }

  start(): void {
    const request = this.current();
    if (!request || this.action() !== 'start') return;
    this.submit(request.id, () => this.requests.start(request.id), {
      summary: 'Request started',
      detail: (started) => `${started.title}, unit ${started.unit.unitNo}, is in progress.`,
      failure: 'Could not start this request.',
    });
  }

  resolve(): void {
    const request = this.current();
    if (!request || this.action() !== 'resolve') return;
    this.resolveFormErrors.submitted.set(true);
    if (this.resolveForm.invalid) {
      this.resolveForm.markAllAsTouched();
      return;
    }
    const note = this.resolveForm.controls.resolveNote.value.trim();
    this.submit(request.id, () => this.requests.resolve(request.id, note, this.resolvePhotos()), {
      summary: 'Request resolved',
      detail: (resolved) => `${resolved.title}, unit ${resolved.unit.unitNo}, is resolved.`,
      failure: 'Could not resolve this request.',
    });
  }

  submitPanel(): void {
    const request = this.current();
    const panel = this.panel();
    if (!request || !panel) return;
    this.panelFormErrors.submitted.set(true);
    if (this.panelForm.invalid) {
      this.panelForm.markAllAsTouched();
      return;
    }
    const note = this.panelForm.controls.note.value.trim();
    if (panel === 'cancel') {
      this.submit(request.id, () => this.requests.cancel(request.id, note), {
        summary: 'Request cancelled',
        detail: (cancelled) => `${cancelled.title}, unit ${cancelled.unit.unitNo}, is cancelled.`,
        failure: 'Could not cancel this request.',
      });
      return;
    }
    this.submit(request.id, () => this.requests.reopen(request.id, note, this.reopenPhotos()), {
      summary: 'Request reopened',
      detail: (reopened) => `${reopened.title}, unit ${reopened.unit.unitNo}, is open again.`,
      failure: 'Could not reopen this request.',
    });
  }

  /** The dialog stays open on the new message. The queue behind it shows who wrote last. */
  onCommentPosted(updated: StaffMaintenanceRequest): void {
    if (this.current()?.id !== updated.id) return;
    this.cancelRefresh();
    this.current.set(updated);
    this.changed.emit();
  }

  private submit(id: string, send: () => Observable<StaffMaintenanceRequest>, outcome: Outcome): void {
    if (this.busy()) return;
    this.cancelRefresh();
    this.busy.set(true);
    this.error.set(null);
    send()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => {
          this.busy.set(false);
          this.current.set(updated);
          this.toast.add({ severity: 'success', summary: outcome.summary, detail: outcome.detail(updated) });
          this.changed.emit();
          // A message not sent yet keeps the dialog open.
          if (!this.hasDraft()) this.visible.set(false);
        },
        error: (error: unknown) => {
          this.busy.set(false);
          this.error.set(apiErrorMessage(error, outcome.failure));
          if (isConflict(error)) this.refresh(id);
        },
      });
  }

  refresh(id: string): void {
    this.cancelRefresh();
    this.refreshSubscription = this.requests
      .get(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (fresh) => {
          const shown = this.current();
          if (shown?.id !== id) return;
          this.current.set(fresh);
          if (shown.status !== fresh.status) this.changed.emit();
        },
        error: () => undefined,
      });
  }

  private cancelRefresh(): void {
    this.refreshSubscription?.unsubscribe();
    this.refreshSubscription = null;
  }
}

function isConflict(error: unknown): boolean {
  return error instanceof HttpErrorResponse && error.status === 409;
}
