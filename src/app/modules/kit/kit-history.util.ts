import { differenceInCalendarDays, format } from 'date-fns';

import { searchOrderedList } from '../../shared/utils/text-search.util';
import type { KitConversationSummary } from './kit-chat.types';

export interface KitHistoryItem {
  conversation: KitConversationSummary;
  /** When it was last used, as short as its group allows. */
  when: string;
}

export interface KitHistoryGroup {
  label: string;
  items: KitHistoryItem[];
}

const WEEK_DAYS = 7;

/** Conversations by age, optionally only those whose title matches `search`. */
export function historyGroups(
  conversations: readonly KitConversationSummary[],
  search: string,
  now: Date,
): KitHistoryGroup[] {
  const today: KitHistoryItem[] = [];
  const week: KitHistoryItem[] = [];
  const older: KitHistoryItem[] = [];

  for (const conversation of searchOrderedList(conversations, search, ({ title }) => title)) {
    const date = new Date(conversation.updatedAt);
    const age = differenceInCalendarDays(now, date);
    if (age < 1) today.push({ conversation, when: format(date, 'h:mm a') });
    else if (age < WEEK_DAYS) week.push({ conversation, when: format(date, 'EEE') });
    else older.push({ conversation, when: format(date, date.getFullYear() === now.getFullYear() ? 'MMM d' : 'MMM d, y') });
  }

  return [
    { label: 'Today', items: today },
    { label: 'Past week', items: week },
    { label: 'Older', items: older },
  ].filter((group) => group.items.length > 0);
}
