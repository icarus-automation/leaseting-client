import { definePreset } from '@primeuix/themes';
import Aura from '@primeuix/themes/aura';

/**
 * Every toast is the same white card: the icon's colour says how it went, and
 * the words stay in the body colours, so a long error reads as easily as "Saved".
 */
const TOAST_TONE = {
  background: 'var(--background)',
  borderColor: 'var(--border)',
  color: 'var(--text-heading)',
  detailColor: 'var(--text-muted)',
  shadow: '0 6px 20px oklch(0.14 0.008 262 / 0.12)',
  closeButton: {
    hoverBackground: 'var(--surface)',
    focusRing: { color: 'var(--primary)', shadow: 'none' },
  },
};

export const AppPreset = definePreset(Aura, {
  primitive: {
    red: {
      50:  'oklch(0.97 0.018 15)',
      100: 'oklch(0.94 0.040 15)',
      200: 'oklch(0.88 0.075 15)',
      300: 'oklch(0.77 0.130 15)',
      400: 'oklch(0.66 0.185 15)',
      500: 'oklch(0.54 0.220 15)',
      600: 'oklch(0.48 0.205 15)',
      700: 'oklch(0.42 0.185 15)',
      800: 'oklch(0.35 0.155 15)',
      900: 'oklch(0.28 0.125 15)',
      950: 'oklch(0.20 0.090 15)',
    },
    borderRadius: {
      none: '0',
      xs:   '2px',
      sm:   '4px',
      md:   '4px',
      lg:   '4px',
      xl:   '6px',
      '2xl':'6px',
      round:'50%',
      full: '9999px',
    },
  },
  semantic: {
    primary: {
      50:  'oklch(0.95 0.030 262)',
      100: 'oklch(0.90 0.060 262)',
      200: 'oklch(0.83 0.090 262)',
      300: 'oklch(0.74 0.120 262)',
      400: 'oklch(0.63 0.150 262)',
      500: 'oklch(0.50 0.160 262)',
      600: 'oklch(0.44 0.160 262)',
      700: 'oklch(0.38 0.150 262)',
      800: 'oklch(0.31 0.130 262)',
      900: 'oklch(0.24 0.100 262)',
      950: 'oklch(0.17 0.080 262)',
    },
    colorScheme: {
      light: {
        primary: {
          color:         '{primary.500}',
          contrastColor: '#ffffff',
          hoverColor:    '{primary.600}',
          activeColor:   '{primary.700}',
        },
        highlight: {
          background:      '{primary.50}',
          focusBackground: '{primary.100}',
          color:           '{primary.700}',
          focusColor:      '{primary.800}',
        },
        surface: {
          0:   'oklch(1.000 0.000 0)',
          50:  'oklch(0.975 0.005 262)',
          100: 'oklch(0.955 0.008 262)',
          200: 'oklch(0.920 0.010 262)',
          300: 'oklch(0.880 0.012 262)',
          400: 'oklch(0.820 0.014 262)',
          500: 'oklch(0.720 0.015 262)',
          600: 'oklch(0.600 0.015 262)',
          700: 'oklch(0.460 0.015 262)',
          800: 'oklch(0.320 0.012 262)',
          900: 'oklch(0.220 0.010 262)',
          950: 'oklch(0.140 0.008 262)',
        },
        formField: {
          // Aura's {surface.500} placeholder is under WCAG AA on white; match the app's muted text.
          placeholderColor: 'var(--text-muted)',
        },
      },
    },
  },
  components: {
    // app-segmented-control: a bordered track on --surface; the chosen segment is solid primary.
    togglebutton: {
      root: {
        padding: '0 0.625rem',
        borderRadius: '3px',
        fontWeight: '500',
        transitionDuration: '150ms',
      },
      content: {
        padding: '0',
        checkedShadow: 'none',
      },
      colorScheme: {
        light: {
          root: {
            background: 'transparent',
            borderColor: 'transparent',
            color: 'var(--text-body)',
            hoverBackground: 'var(--background)',
            hoverColor: 'var(--text-body)',
            checkedBackground: 'var(--primary)',
            checkedBorderColor: 'transparent',
            checkedColor: 'var(--primary-foreground)',
          },
          content: {
            checkedBackground: 'transparent',
          },
        },
      },
    },
    selectbutton: {
      root: {
        borderRadius: 'var(--radius)',
      },
      // Segments wrap onto a new row on narrow screens, so no option is clipped.
      // A toggle is not a native button, so `.p-disabled` stands in for `:disabled`.
      css: `
        .p-selectbutton {
          flex-wrap: wrap;
          gap: 0.25rem;
          max-width: 100%;
          min-height: var(--control-height);
          padding: 0.25rem;
          border: 1px solid var(--border);
          background: var(--surface);
        }

        .p-selectbutton .p-togglebutton,
        .p-selectbutton .p-togglebutton:first-child,
        .p-selectbutton .p-togglebutton:last-child {
          min-height: calc(var(--control-height) - 0.5rem - 2px);
          border-width: 0;
          border-radius: dt('togglebutton.border.radius');
          font-size: 12.5px;
        }

        .p-selectbutton .p-togglebutton.p-disabled {
          opacity: 1;
          pointer-events: auto;
          cursor: not-allowed;
        }

        .p-selectbutton .p-togglebutton.p-disabled:not(.p-togglebutton-checked),
        .p-selectbutton .p-togglebutton.p-disabled:not(.p-togglebutton-checked):hover {
          background: transparent;
          color: var(--text-muted);
        }
      `,
    },
    // app-error-banner
    message: {
      root: {
        borderRadius: 'var(--radius)',
      },
      content: {
        // 0.625rem 0.75rem, plus the 1px the outline takes inside the box.
        padding: 'calc(0.625rem + 1px) calc(0.75rem + 1px)',
        gap: '0.5rem',
      },
      colorScheme: {
        light: {
          error: {
            background: 'var(--muted-destructive)',
            borderColor: 'color-mix(in oklab, var(--destructive) 28%, transparent)',
            color: 'var(--text-body)',
            shadow: 'none',
          },
        },
      },
      // The app's own entrance, and no exit: a cleared error leaves at once.
      css: `
        .p-message {
          outline-offset: -1px;
        }

        .p-message-content {
          font-size: 13px;
        }

        .p-message-enter-active {
          animation: error-in 180ms ease-out both;
        }

        .p-message-leave-active {
          animation: none;
        }
      `,
    },
    // app-pagination: outlined Prev and Next around "Page X of Y".
    paginator: {
      root: {
        padding: '0',
        gap: '0.375rem',
        borderRadius: '0',
        background: 'transparent',
        color: 'var(--text-body)',
      },
      navButton: {
        background: 'var(--background)',
        hoverBackground: 'var(--surface)',
        color: 'var(--text-body)',
        hoverColor: 'var(--text-body)',
        width: 'auto',
        height: '2rem',
        borderRadius: 'var(--radius)',
      },
      currentPageReport: {
        color: 'var(--text-body)',
      },
      // The last rule moves Prev ahead of the report, which Paginator renders first. It only
      // matches when no first-page button sits between them, so a full paginator keeps its order.
      css: `
        .p-paginator-prev,
        .p-paginator-next {
          padding-inline: 0.625rem;
          border: 1px solid var(--border);
          font-size: 13px;
          font-weight: 500;
        }

        .p-paginator-prev.p-disabled,
        .p-paginator-next.p-disabled {
          opacity: 0.45;
          pointer-events: auto;
          cursor: not-allowed;
        }

        .p-paginator-prev-icon,
        .p-paginator-next-icon {
          display: inline-flex;
          align-items: center;
          gap: 0.25rem;
        }

        .p-paginator-current {
          padding-inline: 0.375rem;
          font-size: 13px;
          font-variant-numeric: tabular-nums;
        }

        .p-paginator-current + .p-paginator-prev {
          order: -1;
        }
      `,
    },
    // p-toast (AppToast): one compact card per message, stacked bottom-center.
    toast: {
      root: {
        width: 'min(22rem, calc(100vw - 2rem))',
        borderRadius: 'var(--radius)',
        borderWidth: '1px',
        transitionDuration: '150ms',
      },
      icon: {
        size: '1rem',
      },
      content: {
        padding: '0.75rem 0.625rem 0.75rem 0.875rem',
        gap: '0.625rem',
      },
      text: {
        gap: '0.125rem',
      },
      summary: {
        fontWeight: '500',
        fontSize: '13.5px',
      },
      detail: {
        fontWeight: '400',
        fontSize: '12.5px',
      },
      closeButton: {
        width: '1.5rem',
        height: '1.5rem',
        borderRadius: 'var(--radius)',
      },
      closeIcon: {
        size: '0.75rem',
      },
      colorScheme: {
        light: {
          root: { blur: '0px' },
          info: TOAST_TONE,
          success: TOAST_TONE,
          warn: TOAST_TONE,
          error: TOAST_TONE,
          secondary: TOAST_TONE,
        },
      },
      // The icon sits on the summary's first line; the close button stays quiet.
      css: `
        .p-toast-message {
          margin-bottom: 0.5rem;
        }

        .p-toast-message-icon {
          margin-top: 0.125rem;
        }

        .p-toast-message-success .p-toast-message-icon {
          color: var(--success);
        }

        .p-toast-message-info .p-toast-message-icon {
          color: var(--primary);
        }

        .p-toast-message-warn .p-toast-message-icon {
          color: var(--warning);
        }

        .p-toast-message-error .p-toast-message-icon {
          color: var(--destructive);
        }

        .p-toast-summary {
          line-height: 1.25rem;
        }

        .p-toast-detail {
          line-height: 1.125rem;
        }

        .p-toast-close-button {
          margin-top: -0.125rem;
          color: var(--text-muted);
        }

        .p-toast-close-button:hover {
          color: var(--text-body);
        }
      `,
    },
    toggleswitch: {
      root: {
        gap: '0.125rem',
        shadow: 'none',
        transitionDuration: '150ms',
        slideDuration: '150ms',
        focusRing: {
          width: 'var(--focus-outline-width)',
          style: 'solid',
          color: 'var(--focus-outline-color)',
          offset: 'var(--focus-outline-offset)',
          shadow: 'none',
        },
      },
      handle: {
        size: '1.25rem',
      },
      colorScheme: {
        light: {
          root: {
            // At least 3:1 on white, so an off switch is still easy to see.
            background: 'oklch(0.64 0.012 262)',
            hoverBackground: 'oklch(0.58 0.014 262)',
            disabledBackground: 'oklch(0.64 0.012 262)',
          },
          handle: {
            disabledBackground: '{surface.0}',
          },
        },
      },
      // Someone who can't change a setting can still see whether it is on.
      css: `
        .p-toggleswitch.p-disabled {
          opacity: 0.65;
        }

        .p-toggleswitch.p-disabled .p-toggleswitch-input {
          cursor: not-allowed;
        }

        .p-toggleswitch.p-disabled.p-toggleswitch-checked .p-toggleswitch-slider {
          background: var(--primary);
        }

        @media (prefers-reduced-motion: reduce) {
          .p-toggleswitch-slider,
          .p-toggleswitch-handle {
            transition: none;
          }
        }
      `,
    },
    progressspinner: {
      colorScheme: {
        light: {
          root: {
            colorOne: 'currentColor',
            colorTwo: 'currentColor',
            colorThree: 'currentColor',
            colorFour: 'currentColor',
          },
        },
        dark: {
          root: {
            colorOne: 'currentColor',
            colorTwo: 'currentColor',
            colorThree: 'currentColor',
            colorFour: 'currentColor',
          },
        },
      },
    },
  },
});
