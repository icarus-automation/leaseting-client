import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import type { MenuItem } from 'primeng/api';
import { MessageService } from 'primeng/api';
import { Menu } from 'primeng/menu';
import { Select } from 'primeng/select';
import { Observable, Subject, debounceTime, map, switchMap } from 'rxjs';

import { AuthService } from '../../../../core/auth/auth.service';
import { apiErrorMessage } from '../../../../core/models/api.types';
import type { PageMeta } from '../../../../core/models/api.types';
import type { Invitation } from '../../../../core/models/invitation.types';
import type { Member, MemberAudienceFilter, MemberStatus } from '../../../../core/models/member.types';
import type { PortalAccessResponse } from '../../../../core/models/portal-access.types';
import type { ParkingAttendantResponse } from '../../../../core/models/parking-attendant.types';
import { Avatar } from '../../../../shared/ui/avatar/avatar';
import { Button } from '../../../../shared/ui/button/button';
import { ConfirmService } from '../../../../shared/ui/confirm/confirm.service';
import { EmptyState } from '../../../../shared/ui/empty-state/empty-state';
import { ErrorBanner } from '../../../../shared/ui/error-banner/error-banner';
import { PIcon } from '../../../../shared/ui/icon/icon';
import { Pagination } from '../../../../shared/ui/pagination/pagination';
import { SegmentedControl, type SegmentedOption } from '../../../../shared/ui/segmented-control/segmented-control';
import { Skeleton } from '../../../../shared/ui/skeleton/skeleton';
import { StatusBadge } from '../../../../shared/ui/status-badge/status-badge';
import { showPopupMenu } from '../../../../shared/utils/popup-menu.util';
import { searchList } from '../../../../shared/utils/text-search.util';
import { InvitationsService } from '../../services/invitations.service';
import { MembersService } from '../../services/members.service';
import { ParkingAttendantsService } from '../../services/parking-attendants.service';
import { ResidentLoginsService } from '../../services/resident-logins.service';
import {
  CARD_LINKING_PERMISSION,
  type LastActiveLabel,
  type MemberAction,
  type MemberActor,
  canLinkCards,
  invitationExpiry,
  lastActiveLabel,
  memberActions,
  memberStatusBadge,
  propertyAccessLabel,
} from '../../utils/member-access.util';
import { type PropertyAccessSummary, propertyAccessSummary } from '../../utils/property-access.util';
import { ATTENDANT_HANDHELD_NOTE } from '../../utils/parking-attendant.util';
import { ResidentLoginLookupError, sameEmail } from '../../utils/resident-login.util';
import { AttendantFormDialog } from '../attendant-form-dialog/attendant-form-dialog';
import { AttendantPasswordDialog } from '../attendant-password-dialog/attendant-password-dialog';
import { ChangeRoleDialog } from '../change-role-dialog/change-role-dialog';
import { InviteStaffDialog } from '../invite-staff-dialog/invite-staff-dialog';
import { PropertyAccessDialog } from '../property-access-dialog/property-access-dialog';
import { ResidentLoginDialog } from '../resident-login-dialog/resident-login-dialog';

type StatusFilter = 'ALL' | MemberStatus;

const PAGE_SIZE = 10;
const SEARCH_DEBOUNCE_MS = 250;

const AUDIENCE_OPTIONS: readonly SegmentedOption<MemberAudienceFilter>[] = [
  { value: 'staff', label: 'Staff' },
  { value: 'residents', label: 'Tenants' },
  { value: 'attendants', label: 'Attendants' },
];

const AUDIENCE_NOUNS: Record<MemberAudienceFilter, string> = {
  staff: 'staff',
  residents: 'tenants',
  attendants: 'parking attendants',
};

/** `?audience=` on the Users URL picks the filter; anything else is Staff. */
function audienceFromParam(value: string | null): MemberAudienceFilter {
  return value === 'residents' || value === 'attendants' ? value : 'staff';
}

/** What an attendant's row reads as once the API has turned it on or off. */
function withAttendantStatus(member: Member, attendant: ParkingAttendantResponse): Member {
  return { ...member, status: attendant.status === 'ACTIVE' ? 'ACTIVE' : 'DEACTIVATED' };
}

/** What a tenant's row reads as for this access. A login with no password yet is still invited. */
function withPortalAccess(member: Member, access: PortalAccessResponse): Member {
  return { ...member, status: access.status === 'ACTIVE' || access.status === 'INVITED' ? access.status : 'DEACTIVATED' };
}

@Component({
  selector: 'app-team-members',
  imports: [
    Avatar,
    Button,
    DatePipe,
    FormsModule,
    PIcon,
    Menu,
    Select,
    EmptyState,
    ErrorBanner,
    Pagination,
    SegmentedControl,
    Skeleton,
    StatusBadge,
    ChangeRoleDialog,
    InviteStaffDialog,
    AttendantFormDialog,
    AttendantPasswordDialog,
    ResidentLoginDialog,
    PropertyAccessDialog,
  ],
  templateUrl: './team-members.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TeamMembers {
  private readonly membersApi = inject(MembersService);
  private readonly invitationsApi = inject(InvitationsService);
  private readonly attendantsApi = inject(ParkingAttendantsService);
  private readonly residentLogins = inject(ResidentLoginsService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);

  readonly audienceOptions = AUDIENCE_OPTIONS;
  readonly skeletons = Array.from({ length: 4 });
  readonly handheldNote = ATTENDANT_HANDHELD_NOTE;

  readonly audience = signal<MemberAudienceFilter>(audienceFromParam(this.route.snapshot.queryParamMap.get('audience')));
  readonly status = signal<StatusFilter>('ALL');
  readonly searchText = signal('');
  private readonly query = signal('');
  private readonly search$ = new Subject<string>();

  readonly members = signal<Member[]>([]);
  readonly meta = signal<PageMeta | null>(null);
  readonly membersLoading = signal(true);
  readonly membersError = signal<string | null>(null);

  readonly invitations = signal<Invitation[] | null>(null);
  readonly invitationsError = signal<string | null>(null);

  readonly busyId = signal<string | null>(null);
  readonly flashId = signal<string | null>(null);
  readonly now = signal(new Date());

  readonly inviteOpen = signal(false);
  readonly roleDialogOpen = signal(false);
  readonly roleTarget = signal<Member | null>(null);

  readonly attendantFormOpen = signal(false);
  readonly attendantPasswordOpen = signal(false);
  readonly attendantTarget = signal<Member | null>(null);
  readonly propertyAccessOpen = signal(false);
  readonly propertyAccessTarget = signal<Member | null>(null);
  readonly residentLoginOpen = signal(false);
  /** The email of a login just added, so its row can flash once the list reloads. */
  private pendingFlashEmail: string | null = null;

  readonly overflowItems = signal<MenuItem[]>([]);
  readonly overflowForId = signal<string | null>(null);
  private readonly overflowMenu = viewChild.required<Menu>('overflowMenu');

  readonly canInvite = computed(() => this.auth.can('members:invite'));
  readonly canChangeRoles = computed(() => this.auth.can('members:update'));
  readonly canManageAttendants = computed(() => this.auth.can('parking_attendants:manage'));
  readonly canManageResidentLogins = computed(() => this.auth.can('residents:manage_access'));
  readonly organizationName = computed(() => this.auth.activeOrganization()?.name ?? 'this organization');

  private readonly actor = computed<MemberActor>(() => ({
    userId: this.auth.currentUser()?.id ?? '',
    role: this.auth.currentUser()?.organizationRole ?? null,
    can: (code) => this.auth.can(code),
    propertyAccess: this.auth.propertyAccess(),
  }));
  readonly currentUserId = computed(() => this.actor().userId);

  readonly statusOptions = computed<{ label: string; value: StatusFilter }[]>(() => [
    { label: 'All statuses', value: 'ALL' },
    { label: 'Active', value: 'ACTIVE' },
    { label: 'Invited', value: 'INVITED' },
    { label: this.isStaff() ? 'Deactivated' : 'Login off', value: 'DEACTIVATED' },
  ]);

  readonly isStaff = computed(() => this.audience() === 'staff');
  readonly isResidents = computed(() => this.audience() === 'residents');
  readonly isAttendants = computed(() => this.audience() === 'attendants');
  /** Residents answer for their own lease, so the column is for staff and attendants. */
  readonly showPropertyAccess = computed(() => !this.isResidents());
  /** Staff and attendants sign in to work; a resident row shows when they joined instead. */
  readonly showLastActive = computed(() => !this.isResidents());
  /** A resident or attendant row has actions only for someone who can manage their logins or send them links. */
  readonly showActions = computed(
    () => this.isStaff() || this.members().some((member) => this.actionsFor(member).length > 0),
  );
  /** The one thing to add on this filter: a staff invitation, a resident login, or an attendant. */
  readonly primaryAction = computed<{ label: string; run: () => void } | null>(() => {
    if (this.isStaff()) return this.canInvite() ? { label: 'Invite staff', run: () => this.openInvite() } : null;
    if (this.isResidents()) {
      return this.canManageResidentLogins() ? { label: 'Add tenant login', run: () => this.openAddResidentLogin() } : null;
    }
    return this.canManageAttendants() ? { label: 'Add attendant', run: () => this.openAddAttendant() } : null;
  });
  /** Under Invited, staff are mostly open invitations, so the table shows only when a login is waiting too. */
  readonly showMembers = computed(
    () =>
      !this.isStaff() ||
      this.status() !== 'INVITED' ||
      this.membersError() !== null ||
      (!this.membersLoading() && this.members().length > 0),
  );
  readonly showInvitations = computed(
    () => this.isStaff() && (this.status() === 'ALL' || this.status() === 'INVITED'),
  );
  readonly isFiltered = computed(() => this.query().length > 0 || this.status() !== 'ALL');
  readonly audienceNoun = computed(() => AUDIENCE_NOUNS[this.audience()]);

  /** A typo is forgiven in the part before the @, unless the whole address was typed: most share a domain. */
  readonly visibleInvitations = computed(() => {
    const query = this.query();
    return searchList(
      this.invitations() ?? [],
      query,
      ({ email }) => email,
      ({ email }) => (query.includes('@') ? email : email.split('@')[0]),
    );
  });

  constructor() {
    this.search$
      .pipe(debounceTime(SEARCH_DEBOUNCE_MS), takeUntilDestroyed(this.destroyRef))
      .subscribe((text) => {
        if (text === this.query()) return;
        this.query.set(text);
        this.loadMembers(1);
      });

    // The URL names the filter, so a link or the old attendants address can land on it.
    this.route.queryParamMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((params) => this.applyAudience(audienceFromParam(params.get('audience'))));

    this.loadMembers(1);
    this.loadInvitations();
  }

  onSearch(event: Event): void {
    const text = (event.target as HTMLInputElement).value;
    this.searchText.set(text);
    this.search$.next(text.trim());
  }

  setAudience(audience: MemberAudienceFilter): void {
    if (this.audience() === audience) return;
    this.applyAudience(audience);
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { audience: audience === 'staff' ? null : audience },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  private applyAudience(audience: MemberAudienceFilter): void {
    if (this.audience() === audience) return;
    this.audience.set(audience);
    this.loadMembers(1);
  }

  setStatus(status: StatusFilter): void {
    this.status.set(status);
    this.loadMembers(1);
  }

  clearFilters(): void {
    this.searchText.set('');
    this.query.set('');
    // Supersedes a search still waiting out the debounce.
    this.search$.next('');
    this.status.set('ALL');
    this.loadMembers(1);
  }

  loadMembers(page: number): void {
    const status = this.status();
    this.membersLoading.set(true);
    this.membersError.set(null);
    this.membersApi
      .list({
        audience: this.audience(),
        status: status === 'ALL' ? undefined : status,
        q: this.query() || undefined,
        page,
        limit: PAGE_SIZE,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          this.now.set(new Date());
          this.members.set(result.data);
          this.meta.set(result.meta);
          this.membersLoading.set(false);
          this.flashAddedLogin(result.data);
        },
        error: (error: unknown) => {
          this.membersLoading.set(false);
          this.membersError.set(apiErrorMessage(error, 'Could not load people.'));
        },
      });
  }

  loadInvitations(): void {
    this.invitations.set(null);
    this.invitationsError.set(null);
    this.invitationsApi
      .list()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (list) => {
          this.now.set(new Date());
          this.invitations.set(list);
        },
        error: (error: unknown) =>
          this.invitationsError.set(apiErrorMessage(error, 'Could not load invitations.')),
      });
  }

  linksCards(member: Member): boolean {
    return canLinkCards(member);
  }

  statusBadge(member: Member) {
    return memberStatusBadge(member);
  }

  propertyAccess(member: Member): PropertyAccessSummary | null {
    return propertyAccessLabel(member);
  }

  invitationAccess(invitation: Invitation): PropertyAccessSummary {
    return propertyAccessSummary(invitation.propertyAccess);
  }

  lastActive(member: Member): LastActiveLabel {
    return lastActiveLabel(member.lastActiveAt, this.now());
  }

  expiry(invitation: Invitation) {
    return invitationExpiry(invitation, this.now());
  }

  actionsFor(member: Member): MemberAction[] {
    return memberActions(this.actor(), member);
  }

  openInvite(): void {
    this.inviteOpen.set(true);
  }

  onInvited(invitation: Invitation): void {
    this.toast.add({ severity: 'success', summary: 'Invitation sent', detail: invitation.email });
    this.flashId.set(invitation.id);
    if (!this.showInvitations()) {
      this.audience.set('staff');
      this.status.set('ALL');
      this.loadMembers(1);
    }
    this.loadInvitations();
  }

  openAddAttendant(): void {
    this.attendantFormOpen.set(true);
  }

  openAddResidentLogin(): void {
    this.residentLoginOpen.set(true);
  }

  onAttendantAdded(attendant: ParkingAttendantResponse): void {
    this.toast.add({ severity: 'success', summary: 'Attendant added', detail: attendant.email });
    this.showNewLogin(attendant.email);
  }

  onAttendantPasswordReset(member: Member): void {
    this.toast.add({ severity: 'success', summary: 'Password reset', detail: member.name });
    this.flashId.set(member.id);
  }

  onResidentInvited(email: string): void {
    this.toast.add({ severity: 'success', summary: 'Invite sent', detail: email });
    this.showNewLogin(email);
  }

  openActions(event: Event, member: Member): void {
    const items: MenuItem[] = this.actionsFor(member).map((action) => this.menuItem(action, member));
    this.overflowItems.set(items);
    this.overflowForId.set(member.id);
    showPopupMenu(this.overflowMenu(), event, items);
  }

  onPropertyAccessChanged(member: Member): void {
    const { label } = propertyAccessSummary(member.propertyAccess);
    this.toast.add({ severity: 'success', summary: 'Property access saved', detail: `${member.name}: ${label}.` });
    this.replaceMember(member);
  }

  onRoleChanged(member: Member): void {
    this.toast.add({
      severity: 'success',
      summary: 'Role changed',
      detail: `${member.name} is now ${member.roleName ?? 'on a new role'}.`,
    });
    this.replaceMember(member);
  }

  resend(invitation: Invitation): void {
    this.runOnInvitation(invitation, () => this.invitationsApi.resend(invitation.id), 'Invitation resent');
  }

  confirmRevoke(invitation: Invitation): void {
    this.confirm.danger({
      header: 'Revoke invitation?',
      message: `The link sent to ${invitation.email} stops working. You can invite them again later.`,
      acceptLabel: 'Revoke invitation',
      onAccept: () =>
        this.runOnInvitation(invitation, () => this.invitationsApi.revoke(invitation.id), 'Invitation revoked'),
    });
  }

  private menuItem(action: MemberAction, member: Member): MenuItem {
    switch (action) {
      case 'change-role':
        return { label: 'Change role', command: () => this.openChangeRole(member) };
      case 'property-access':
        return { label: 'Property access', command: () => this.openPropertyAccess(member) };
      case 'transfer-ownership':
        return { label: 'Transfer ownership', command: () => this.confirmTransfer(member) };
      case 'deactivate':
        return {
          label: 'Deactivate',
          styleClass: 'row-overflow-danger',
          command: () => this.confirmDeactivate(member),
        };
      case 'reactivate':
        return { label: 'Reactivate', command: () => this.reactivate(member) };
      case 'resend-invite':
        return { label: 'Resend invite', command: () => this.resendInvite(member) };
      case 'send-password-reset':
        return { label: 'Send password reset link', command: () => this.sendPasswordReset(member) };
      case 'reset-password':
        return { label: 'Reset password', command: () => this.openAttendantPassword(member) };
      case 'allow-card-linking':
        return { label: 'Allow card linking', command: () => this.setCardLinking(member, true) };
      case 'stop-card-linking':
        return { label: 'Stop card linking', command: () => this.setCardLinking(member, false) };
      case 'disable-login':
        return {
          label: member.audience === 'resident' ? 'Disable login' : 'Disable',
          styleClass: 'row-overflow-danger',
          command: () => this.confirmDisableLogin(member),
        };
      case 'enable-login':
        return {
          label: member.audience === 'resident' ? 'Enable login' : 'Enable',
          command: () => this.enableLogin(member),
        };
    }
  }

  /** The terminal reads an attendant's permissions when they sign in. */
  private setCardLinking(member: Member, allowed: boolean): void {
    this.runOnMember(
      member,
      () =>
        this.attendantsApi
          .setPermissions(member.userId, allowed ? [CARD_LINKING_PERMISSION] : [])
          .pipe(map((attendant) => ({ ...member, grantedPermissions: attendant.grantedPermissions }))),
      allowed ? `${member.name} can link cards from their next sign-in` : `${member.name} can no longer link cards`,
    );
  }

  private openAttendantPassword(member: Member): void {
    this.attendantTarget.set(member);
    this.attendantPasswordOpen.set(true);
  }

  private resendInvite(member: Member): void {
    this.emailLink(member, this.membersApi.resendInvite(member.id), {
      sent: 'Invite sent',
      failed: 'Could not send the invite',
    });
  }

  private sendPasswordReset(member: Member): void {
    this.emailLink(member, this.membersApi.sendPasswordReset(member.id), {
      sent: 'Password reset link sent',
      failed: 'Could not send the password reset link',
    });
  }

  private emailLink(member: Member, request: Observable<unknown>, summary: { sent: string; failed: string }): void {
    this.busyId.set(member.id);
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.busyId.set(null);
        this.toast.add({ severity: 'success', summary: summary.sent, detail: member.email });
        this.flashId.set(member.id);
      },
      error: (error: unknown) => {
        this.busyId.set(null);
        this.toast.add({ severity: 'error', summary: summary.failed, detail: apiErrorMessage(error) });
        // The row's status moved on since it loaded, so its actions are out of date.
        if ((error as { status?: number }).status === 409) this.loadMembers(this.meta()?.page ?? 1);
      },
    });
  }

  private confirmDisableLogin(member: Member): void {
    if (member.audience === 'resident') {
      this.confirm.danger({
        header: `Disable ${member.name}'s login?`,
        message: `${member.name} can't sign in to the Residence Care app until you enable the login, and any open session is signed out. Their lease and billing stay as they are.`,
        acceptLabel: 'Disable login',
        onAccept: () =>
          this.runOnMember(
            member,
            () => this.residentLoginCall(member, (residentId) => this.residentLogins.disable(residentId)),
            `${member.name}'s login disabled`,
          ),
      });
      return;
    }
    this.confirm.danger({
      header: 'Disable attendant?',
      message: `${member.name} can no longer sign in, and any handheld signed in as them is signed out. Past transactions are kept.`,
      acceptLabel: 'Disable attendant',
      onAccept: () =>
        this.runOnMember(
          member,
          () => this.attendantsApi.disable(member.userId).pipe(map((attendant) => withAttendantStatus(member, attendant))),
          'Attendant disabled',
        ),
    });
  }

  private enableLogin(member: Member): void {
    if (member.audience === 'resident') {
      this.runOnMember(
        member,
        () => this.residentLoginCall(member, (residentId) => this.residentLogins.enable(residentId)),
        `${member.name}'s login enabled`,
      );
      return;
    }
    this.runOnMember(
      member,
      () => this.attendantsApi.enable(member.userId).pipe(map((attendant) => withAttendantStatus(member, attendant))),
      'Attendant enabled',
    );
  }

  /** Finds the resident behind the login, makes the call, and returns the row as it now reads. */
  private residentLoginCall(
    member: Member,
    call: (residentId: string) => Observable<PortalAccessResponse>,
  ): Observable<Member> {
    return this.residentLogins.findResidentId(member).pipe(
      switchMap((residentId) => call(residentId)),
      map((access) => withPortalAccess(member, access)),
    );
  }

  /** After adding a login: drop filters that could hide it, reload, and flash its row. */
  private showNewLogin(email: string): void {
    this.pendingFlashEmail = email;
    this.clearFilters();
  }

  private flashAddedLogin(rows: Member[]): void {
    const email = this.pendingFlashEmail;
    if (!email) return;
    this.pendingFlashEmail = null;
    const added = rows.find((row) => sameEmail(row.email, email));
    if (added) this.flashId.set(added.id);
  }

  private openPropertyAccess(member: Member): void {
    this.propertyAccessTarget.set(member);
    this.propertyAccessOpen.set(true);
  }

  private openChangeRole(member: Member): void {
    this.roleTarget.set(member);
    this.roleDialogOpen.set(true);
  }

  private confirmDeactivate(member: Member): void {
    this.confirm.danger({
      header: `Deactivate ${member.name}?`,
      message: `${member.name} is signed out everywhere and can't open ${this.organizationName()} until an owner or admin reactivates them. Their records and history stay.`,
      acceptLabel: 'Deactivate member',
      onAccept: () =>
        this.runOnMember(member, () => this.membersApi.deactivate(member.id), `${member.name} deactivated`),
    });
  }

  private reactivate(member: Member): void {
    this.runOnMember(member, () => this.membersApi.reactivate(member.id), `${member.name} reactivated`);
  }

  private confirmTransfer(member: Member): void {
    this.confirm.danger({
      header: 'Transfer ownership?',
      message: `Make ${member.name} the owner of ${this.organizationName()}? You become an admin, and only the new owner can transfer ownership again or change admins.`,
      acceptLabel: 'Transfer ownership',
      onAccept: () => this.transfer(member),
    });
  }

  private transfer(member: Member): void {
    this.busyId.set(member.id);
    this.membersApi
      .transferOwnership(member.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ newOwner }) => {
          this.busyId.set(null);
          this.toast.add({ severity: 'success', summary: 'Ownership transferred', detail: `${newOwner.name} is now the owner.` });
          this.flashId.set(newOwner.id);
          // Your own role changed with it; the actions above follow the new one.
          this.auth.refreshMe().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ error: () => undefined });
          this.loadMembers(this.meta()?.page ?? 1);
        },
        error: (error: unknown) => {
          this.busyId.set(null);
          this.toast.add({
            severity: 'error',
            summary: 'Could not transfer ownership',
            detail: apiErrorMessage(error),
          });
        },
      });
  }

  private runOnMember(member: Member, request: () => Observable<Member>, summary: string): void {
    this.busyId.set(member.id);
    request()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => {
          this.busyId.set(null);
          this.toast.add({ severity: 'success', summary });
          this.replaceMember(updated);
        },
        error: (error: unknown) => {
          this.busyId.set(null);
          this.toast.add({
            severity: 'error',
            summary: `Could not update ${member.name}`,
            detail: error instanceof ResidentLoginLookupError ? error.message : apiErrorMessage(error),
          });
        },
      });
  }

  private runOnInvitation(invitation: Invitation, request: () => Observable<Invitation>, summary: string): void {
    this.busyId.set(invitation.id);
    request()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => {
          this.busyId.set(null);
          this.toast.add({ severity: 'success', summary, detail: updated.email });
          this.now.set(new Date());
          this.invitations.update((list) =>
            (list ?? [])
              .map((existing) => (existing.id === updated.id ? updated : existing))
              .filter((existing) => existing.status === 'PENDING' || existing.status === 'EXPIRED'),
          );
          if (updated.status === 'PENDING') this.flashId.set(updated.id);
        },
        error: (error: unknown) => {
          this.busyId.set(null);
          this.toast.add({ severity: 'error', summary: 'Could not update the invitation', detail: apiErrorMessage(error) });
          this.loadInvitations();
        },
      });
  }

  /** Swaps the row in place, unless the status filter no longer matches it. */
  private replaceMember(updated: Member): void {
    const status = this.status();
    const stillMatches = status === 'ALL' || status === updated.status;
    if (!stillMatches) {
      this.loadMembers(this.meta()?.page ?? 1);
      return;
    }
    this.members.update((list) => list.map((existing) => (existing.id === updated.id ? updated : existing)));
    this.flashId.set(updated.id);
  }
}
