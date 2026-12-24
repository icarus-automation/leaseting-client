import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { type VariantProps, cva } from 'class-variance-authority';
import { ProgressSpinner } from 'primeng/progressspinner';

const buttonClasses = cva(
  'inline-flex items-center justify-center rounded-base no-underline transition-colors duration-150 ease-out ' +
    'disabled:cursor-not-allowed disabled:opacity-[0.65] data-loading:[&>svg]:hidden motion-reduce:transition-none',
  {
    variants: {
      // `not-disabled:` rather than `enabled:`, which never matches a link.
      variant: {
        /** The one main action. */
        primary:
          'border-none bg-primary font-semibold text-primary-foreground not-disabled:hover:bg-primary-hover not-disabled:active:bg-primary-active',
        /** Everything beside it: Cancel, Edit, Export. */
        secondary: 'border border-border bg-background font-medium not-disabled:hover:bg-surface',
        /** Adds another row or section. */
        dashed: 'border border-dashed border-border bg-background font-medium not-disabled:hover:bg-surface',
        /** No box until hovered: close buttons and quiet icons. */
        ghost: 'border-none bg-transparent font-medium not-disabled:hover:bg-surface',
        /** Confirms something that can't be undone. */
        danger: 'border-none bg-destructive font-semibold text-primary-foreground not-disabled:hover:opacity-90',
        /** Starts something destructive, and says so at rest. */
        'danger-outline':
          'border border-border bg-background font-medium text-destructive not-disabled:hover:bg-muted-destructive',
        /** The same in a row of other actions: secondary at rest, red on hover. */
        'danger-quiet':
          'border border-border bg-background font-medium not-disabled:hover:border-[color-mix(in_oklab,var(--destructive)_35%,transparent)] not-disabled:hover:bg-muted-destructive not-disabled:hover:text-destructive',
      },
      size: {
        xs: 'h-7 gap-1.5 px-2 text-[12.5px]',
        sm: 'h-8 gap-1.5 px-3 text-[12.5px]',
        md: 'h-9 gap-2 px-3.5 text-[13px]',
        /** As tall as a form field, to sit beside one. */
        lg: 'h-10 gap-2 px-3 text-[13px]',
        /** The full-width button of a sign-in form. */
        xl: 'h-11 gap-2 px-4 text-sm',
        'icon-xs': 'size-7 p-0',
        'icon-sm': 'size-8 p-0',
        'icon-md': 'size-9 p-0',
      },
    },
    compoundVariants: [
      { variant: ['secondary', 'dashed', 'danger-quiet'], size: ['xs', 'sm', 'md', 'lg', 'xl'], class: 'text-body' },
      { variant: 'ghost', size: ['xs', 'sm', 'md', 'lg', 'xl'], class: 'text-muted not-disabled:hover:text-body' },
      // A lone icon is quieter than a label.
      { variant: 'danger-quiet', size: ['icon-xs', 'icon-sm', 'icon-md'], class: 'text-muted' },
      {
        variant: ['secondary', 'dashed', 'ghost'],
        size: ['icon-xs', 'icon-sm', 'icon-md'],
        class: 'text-muted not-disabled:hover:text-body',
      },
    ],
  },
);

type ButtonVariants = VariantProps<typeof buttonClasses>;
export type ButtonVariant = NonNullable<ButtonVariants['variant']>;
export type ButtonSize = NonNullable<ButtonVariants['size']>;

/**
 * Every boxed button, and every link that looks like one. `class` on the host is
 * for layout only (margins, width): colors, height and padding come from here.
 *
 * `loading` puts a spinner before the label, in place of the button's own icon.
 * It does not disable the button: the host's `disabled` says when it can be used.
 */
@Component({
  // An attribute, so the host stays a native button or link.
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: 'button[appButton], a[appButton]',
  imports: [ProgressSpinner],
  template: `
    @if (loading()) {
      <p-progress-spinner
        class="m-0 shrink-0"
        [class]="spinnerSize()"
        strokeWidth="6"
        animationDuration=".65s"
        aria-hidden="true"
      />
    }
    <ng-content />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class]': 'classes()',
    '[attr.aria-busy]': 'loading() || null',
    '[attr.data-loading]': "loading() ? '' : null",
  },
})
export class Button {
  readonly variant = input<ButtonVariant>('primary');
  readonly size = input<ButtonSize>('md');
  readonly loading = input(false);

  protected readonly classes = computed(() => buttonClasses({ variant: this.variant(), size: this.size() }));
  protected readonly spinnerSize = computed(() =>
    ['xs', 'sm', 'icon-xs', 'icon-sm'].includes(this.size()) ? 'h-3 w-3' : 'h-3.5 w-3.5',
  );
}
