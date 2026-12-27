import { Component, ChangeDetectionStrategy, input, output } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';

import type { PropertyListItem } from '../../../../core/models/property.types';
import { Button } from '../../../../shared/ui/button/button';
import { PIcon } from '../../../../shared/ui/icon/icon';
import { StatusBadge } from '../../../../shared/ui/status-badge/status-badge';
import { floorSummaryBadges } from '../../../../shared/utils/unit-tone.util';
import { MediaThumb } from '../media-thumb/media-thumb';

@Component({
  selector: 'app-property-card',
  imports: [Button, NgTemplateOutlet, RouterLink, PIcon, StatusBadge, MediaThumb],
  templateUrl: './property-card.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PropertyCard {
  readonly property = input.required<PropertyListItem>();
  /** Show Edit and Archive, or Restore: the viewer holds `properties:manage`. */
  readonly manageable = input(true);
  /** An archived property does not open until it is restored. */
  readonly archived = input(false);
  readonly edit = output<void>();
  readonly archive = output<void>();
  readonly restore = output<void>();
  readonly floorSummaryBadges = floorSummaryBadges;
}
