import { Routes, type UrlMatchResult, type UrlSegment } from '@angular/router';

/**
 * `/kit` and `/kit/:id` as one route, so opening a conversation keeps the page,
 * its history and an open drawer instead of building them again.
 */
export function kitChatMatcher(segments: UrlSegment[]): UrlMatchResult | null {
  if (segments.length > 1) return null;
  const [id] = segments;
  return { consumed: segments, posParams: id ? { id } : {} };
}

export const KIT_ROUTES: Routes = [
  { path: 'usage', loadComponent: () => import('./kit-usage').then((m) => m.KitUsage) },
  { matcher: kitChatMatcher, loadComponent: () => import('./kit-chat').then((m) => m.KitChat) },
];
