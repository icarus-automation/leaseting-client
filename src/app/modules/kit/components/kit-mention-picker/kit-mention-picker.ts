import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { Avatar } from '../../../../shared/ui/avatar/avatar';
import { type KitMentionOption, type KitMentionStatus, MENTIONS_MAX } from '../../kit-mention.util';

/** Tenants not living in their unit yet, or any more, say so beside it. */
const STATUS_TAGS: Partial<Record<KitMentionStatus, { tag: string; description: string }>> = {
  UPCOMING: { tag: 'Upcoming', description: 'upcoming tenant' },
  FORMER: { tag: 'Former', description: 'former tenant' },
};

export interface KitMentionRow {
  option: KitMentionOption;
  /**
   * The muted label on the right: the unit, then Upcoming or Former, then the
   * property when the name and unit alone are ambiguous. The tag comes before
   * the property so a long property name never cuts it off.
   */
  place: string;
  /** Everything a screen reader needs to tell two same-name tenants apart. */
  description: string;
}

/**
 * The floating list of tenants above Kit's message box. It only draws: the
 * composer owns the query, the active row and the keyboard, and keeps focus in
 * the text box (rows are picked on mousedown so the box never blurs).
 */
@Component({
  selector: 'app-kit-mention-picker',
  imports: [Avatar],
  templateUrl: './kit-mention-picker.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class KitMentionPicker {
  readonly listId = input.required<string>();
  readonly options = input<KitMentionOption[]>([]);
  readonly activeIndex = input(0);
  readonly query = input('');
  readonly loading = input(false);
  readonly failed = input(false);
  readonly limitReached = input(false);

  readonly mentionsMax = MENTIONS_MAX;

  readonly picked = output<KitMentionOption>();
  readonly activated = output<number>();

  readonly rows = computed<KitMentionRow[]>(() => {
    const options = this.options();
    const unitCounts = new Map<string, number>();
    for (const option of options) {
      const key = `${option.name.toLowerCase()}|${unitLabel(option)}`;
      unitCounts.set(key, (unitCounts.get(key) ?? 0) + 1);
    }
    return options.map((option) => {
      const unit = unitLabel(option);
      const clashes = (unitCounts.get(`${option.name.toLowerCase()}|${unit}`) ?? 0) > 1;
      const status = STATUS_TAGS[option.status];
      const place = [unit, status?.tag, clashes ? option.propertyName : null].filter(Boolean).join(' · ');
      const description = [option.name, unit, option.propertyName, status?.description].filter(Boolean).join(', ');
      return { option, place, description };
    });
  });

  optionId(index: number): string {
    return `${this.listId()}-option-${index}`;
  }
}

function unitLabel(option: KitMentionOption): string {
  return option.unitNo ? `Unit ${option.unitNo}` : 'No unit';
}
