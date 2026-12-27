import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter } from '@angular/router';
import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import { providePrimeNG } from 'primeng/config';
import { ConfirmationService, MessageService } from 'primeng/api';

import { routes } from './app.routes';
import { AppPreset } from './app.preset';
import {
  credentialsInterceptor,
  envelopeInterceptor,
  sessionExpiredInterceptor,
} from './core/http/api.interceptors';
import { backgroundInterceptor } from './core/http/background.interceptor';
import { cacheWireResponseInterceptor } from './core/http/cache.interceptor';

const httpInterceptorsOuterToInner = [
  credentialsInterceptor,
  envelopeInterceptor,
  sessionExpiredInterceptor,
  backgroundInterceptor,
  cacheWireResponseInterceptor,
] as const;

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    provideHttpClient(
      withFetch(),
      withInterceptors([...httpInterceptorsOuterToInner]),
    ),
    MessageService,
    ConfirmationService,
    providePrimeNG({
      // Keep overlays (selects, datepickers) ABOVE modal drawers/dialogs —
      // PrimeNG's defaults put overlay (1000) under modal (1100), which made
      // dropdowns inside drawers unclickable. Mirrors the --z-* scale in styles.css.
      zIndex: {
        modal: 1300,
        overlay: 1400,
        menu: 1400,
        tooltip: 1500,
      },
      // Every date field reads like "Dec 20, 2026". Pickers also say so with their own
      // dateFormat. This default covers a new one that forgets; API payloads stay yyyy-MM-dd.
      translation: { dateFormat: 'M d, yy' },
      theme: {
        preset: AppPreset,
        options: {
          darkModeSelector: '.p-dark',
          cssLayer: {
            name: 'primeng',
            order: 'base, primeng, utilities',
          },
        },
      },
    }),
  ],
};
