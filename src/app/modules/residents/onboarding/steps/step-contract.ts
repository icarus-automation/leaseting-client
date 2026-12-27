import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ProgressSpinner } from 'primeng/progressspinner';

import { apiErrorMessage } from '../../../../core/models/api.types';
import type { ContractStepData, OnboardingDetail } from '../../../../core/models/onboarding.types';
import { ActionBar } from '../../../../shared/ui/action-bar/action-bar';
import { Button } from '../../../../shared/ui/button/button';
import { PIcon } from '../../../../shared/ui/icon/icon';
import { ResidentsService } from '../../services/residents.service';

const ACCEPTED_TYPES = 'application/pdf,image/png,image/jpeg,image/webp';
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const DOC_LABEL = 'Onboarding · Signed contract';

@Component({
  selector: 'app-step-contract',
  imports: [ActionBar, Button, ProgressSpinner, PIcon],
  templateUrl: './step-contract.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StepContract {
  private readonly residents = inject(ResidentsService);
  private readonly destroyRef = inject(DestroyRef);

  readonly detail = input.required<OnboardingDetail>();
  readonly busy = input(false);
  readonly next = output<ContractStepData>();
  readonly back = output<void>();

  readonly acceptedTypes = ACCEPTED_TYPES;

  readonly documentId = linkedSignal<string | null>(() => {
    const saved = this.detail().stepsState.contract?.data as Partial<ContractStepData> | undefined;
    return saved?.documentId ?? null;
  });
  readonly deferred = linkedSignal<boolean>(() => {
    const saved = this.detail().stepsState.contract?.data as Partial<ContractStepData> | undefined;
    return saved?.deferred ?? false;
  });

  readonly uploadedName = signal<string | null>(null);
  readonly uploading = signal(false);
  readonly errorMessage = signal<string | null>(null);

  readonly canProceed = computed(() => Boolean(this.documentId()) || this.deferred());

  private readonly fileInput = viewChild.required<ElementRef<HTMLInputElement>>('fileInput');

  attach(): void {
    this.fileInput().nativeElement.click();
  }

  toggleDeferred(): void {
    this.deferred.update((value) => !value);
  }

  onFilePicked(event: Event): void {
    const inputEl = event.target as HTMLInputElement;
    const file = inputEl.files?.[0];
    inputEl.value = '';
    if (!file) return;

    if (file.size > MAX_FILE_BYTES) {
      this.errorMessage.set('That file is over 10 MB. Upload a smaller scan.');
      return;
    }
    const resident = this.detail().resident;
    if (!resident) {
      this.errorMessage.set('Complete the tenant step first.');
      return;
    }

    this.errorMessage.set(null);
    this.uploading.set(true);
    this.residents
      .uploadDocument(resident.id, file, DOC_LABEL)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (document) => {
          this.uploading.set(false);
          this.documentId.set(document.id);
          this.uploadedName.set(document.fileName);
          this.deferred.set(false);
        },
        error: (error: unknown) => {
          this.uploading.set(false);
          this.errorMessage.set(apiErrorMessage(error, 'The upload did not go through. Try again.'));
        },
      });
  }

  submit(): void {
    const documentId = this.documentId();
    this.next.emit(documentId ? { documentId } : { deferred: true });
  }
}
