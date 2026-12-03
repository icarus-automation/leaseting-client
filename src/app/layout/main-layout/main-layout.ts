import { Component, ChangeDetectionStrategy, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs/operators';

import { AuthService } from '../../core/auth/auth.service';
import { contentWidthFromSnapshot } from '../content-width';
import { Sidebar } from '../sidebar/sidebar';
import { Header } from '../header/header';
import { NavDrawerService } from '../nav-drawer.service';
import { CommandPalette } from '../../shared/ui/command-palette/command-palette';
import { KitBadge } from '../../shared/ui/kit/kit-badge';
import { KitCelebration } from '../../shared/ui/kit/kit-celebration/kit-celebration';

@Component({
  selector: 'app-main-layout',
  imports: [RouterOutlet, Sidebar, Header, CommandPalette, KitBadge, KitCelebration],
  templateUrl: './main-layout.html',
  styleUrl: './main-layout.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'drawer.close()',
  },
})
export class MainLayout {
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  protected readonly drawer = inject(NavDrawerService);

  readonly drawerOpen = this.drawer.open;

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map(() => this.router.url),
    ),
    { initialValue: this.router.url },
  );

  readonly canUseKit = computed(() => this.auth.can('kit:use'));

  readonly showKitBadge = computed(() => {
    const url = this.url();
    return this.canUseKit() && !url.startsWith('/dashboard') && !url.startsWith('/kit');
  });

  readonly contentWidth = computed(() => {
    void this.url();
    return contentWidthFromSnapshot(this.router.routerState.snapshot.root);
  });
}
