import { inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

/**
 * Opens a record a link names in the query string, such as
 * `/work-orders?request=<id>` from the morning brief, then drops the param so
 * Back and a reload do not open it again. Call from a constructor.
 */
export function watchOpenParam(name: string, open: (value: string) => void): void {
  const route = inject(ActivatedRoute);
  const router = inject(Router);

  route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((params) => {
    const value = params.get(name)?.trim();
    if (!value) return;
    open(value);
    void router.navigate([], {
      relativeTo: route,
      queryParams: { [name]: null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  });
}
