import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  afterNextRender,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';

import type { FloorDetail, FloorUnitItem } from '../../../../core/models/property.types';
import { Button } from '../../../../shared/ui/button/button';
import { EmptyState } from '../../../../shared/ui/empty-state/empty-state';
import { PIcon } from '../../../../shared/ui/icon/icon';
import { PLAN_MIN_HEIGHT_PX, PLAN_VIEWPORT_RESERVE_PX } from '../../floor-plan.constants';
import { PlanLoadFrame } from '../plan-load-frame/plan-load-frame';
import { unitTone, unitToneLabel } from '../../../../shared/utils/unit-tone.util';

@Component({
  selector: 'app-floor-plan-viewer',
  imports: [Button, PIcon, EmptyState, PlanLoadFrame],
  templateUrl: './floor-plan-viewer.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FloorPlanViewer {
  private readonly destroyRef = inject(DestroyRef);

  readonly floor = input.required<FloorDetail>();
  readonly selectedUnitId = input<string | null>(null);
  /** The viewer holds `units:manage`. */
  readonly canAddUnits = input(true);
  /** The viewer holds `properties:manage`, which covers floor plans. */
  readonly canEditFloor = input(true);

  readonly unitClicked = output<FloorUnitItem>();
  readonly uploadPlanRequested = output<void>();
  readonly addUnitRequested = output<void>();

  readonly planAspect = signal(16 / 9);
  private readonly viewportHeight = signal(0);
  private readonly planSrc = computed(() => this.floor().planImageUrl);
  readonly planReady = linkedSignal(() => {
    this.planSrc();
    return false;
  });

  readonly maxPlanWidth = computed(() => {
    const viewport = this.viewportHeight();
    if (viewport === 0) return null;
    const budget = Math.max(PLAN_MIN_HEIGHT_PX, viewport - PLAN_VIEWPORT_RESERVE_PX);
    return Math.round(budget * this.planAspect());
  });

  readonly mappedUnits = computed(() =>
    this.floor().units.filter(
      (unit) => (unit.mapCoordinates?.points?.length ?? 0) >= 3,
    ),
  );

  readonly unmappedUnits = computed(() =>
    this.floor().units.filter(
      (unit) => (unit.mapCoordinates?.points?.length ?? 0) < 3,
    ),
  );

  readonly chipUnits = computed(() =>
    this.floor().planImageUrl ? this.unmappedUnits() : this.floor().units,
  );

  constructor() {
    afterNextRender(() => {
      this.viewportHeight.set(window.innerHeight);
      const onResize = () => this.viewportHeight.set(window.innerHeight);
      window.addEventListener('resize', onResize);
      this.destroyRef.onDestroy(() => window.removeEventListener('resize', onResize));
    });
  }

  onPlanDecoded(image: HTMLImageElement): void {
    this.planReady.set(true);
    if (image.naturalHeight > 0) this.planAspect.set(image.naturalWidth / image.naturalHeight);
  }

  pointsAttr(unit: FloorUnitItem): string {
    return (unit.mapCoordinates?.points ?? [])
      .map(([x, y]) => `${x * 100},${y * 100}`)
      .join(' ');
  }

  fillClass(unit: FloorUnitItem): string {
    switch (unitTone(unit)) {
      case 'vacant':
        return 'fill-muted-vacant stroke-vacant';
      case 'destructive':
        return 'fill-muted-destructive stroke-destructive';
      default:
        return 'fill-muted-success stroke-success';
    }
  }

  dotClass(unit: FloorUnitItem): string {
    switch (unitTone(unit)) {
      case 'vacant':
        return 'bg-vacant';
      case 'destructive':
        return 'bg-destructive';
      default:
        return 'bg-success';
    }
  }

  statusLabel(unit: FloorUnitItem): string {
    return unitToneLabel(unit);
  }

  unitTitle(unit: FloorUnitItem): string {
    if (unit.status === 'SOLD') {
      const owner = unit.currentOwner ? `Owner ${unit.currentOwner.residentName}` : 'Owner';
      return `Unit ${unit.unitNo} · Sold, ${owner}`;
    }
    if (unit.status === 'AVAILABLE') return `Unit ${unit.unitNo} · Available`;
    const resident = unit.activeLease ? `, ${unit.activeLease.residentName}` : '';
    return `Unit ${unit.unitNo} · ${this.statusLabel(unit)}${resident}`;
  }

  onPolygonKeydown(event: KeyboardEvent, unit: FloorUnitItem): void {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      this.unitClicked.emit(unit);
    }
  }
}
