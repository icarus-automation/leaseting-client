import { alignLeft } from '@primeicons/core/align-left';
import { arrowLeft } from '@primeicons/core/arrow-left';
import { arrowRight } from '@primeicons/core/arrow-right';
import { arrowUp } from '@primeicons/core/arrow-up';
import { arrowUpRight } from '@primeicons/core/arrow-up-right';
import { ban } from '@primeicons/core/ban';
import { bars } from '@primeicons/core/bars';
import { bell } from '@primeicons/core/bell';
import { bitcoin } from '@primeicons/core/bitcoin';
import { bolt } from '@primeicons/core/bolt';
import { book } from '@primeicons/core/book';
import { briefcase } from '@primeicons/core/briefcase';
import { building } from '@primeicons/core/building';
import { buildingColumns } from '@primeicons/core/building-columns';
import { calculator } from '@primeicons/core/calculator';
import { calendar } from '@primeicons/core/calendar';
import { calendarClock } from '@primeicons/core/calendar-clock';
import { camera } from '@primeicons/core/camera';
import { car } from '@primeicons/core/car';
import { chartBar } from '@primeicons/core/chart-bar';
import { chartLine } from '@primeicons/core/chart-line';
import { chartPie } from '@primeicons/core/chart-pie';
import { check } from '@primeicons/core/check';
import { checkCircle } from '@primeicons/core/check-circle';
import { chevronDown } from '@primeicons/core/chevron-down';
import { chevronLeft } from '@primeicons/core/chevron-left';
import { chevronRight } from '@primeicons/core/chevron-right';
import { chevronUp } from '@primeicons/core/chevron-up';
import { circle } from '@primeicons/core/circle';
import { clock } from '@primeicons/core/clock';
import { cog } from '@primeicons/core/cog';
import { comments } from '@primeicons/core/comments';
import { copy } from '@primeicons/core/copy';
import { crown } from '@primeicons/core/crown';
import { desktop } from '@primeicons/core/desktop';
import { download } from '@primeicons/core/download';
import { ellipsisV } from '@primeicons/core/ellipsis-v';
import { envelope } from '@primeicons/core/envelope';
import { exclamationCircle } from '@primeicons/core/exclamation-circle';
import { exclamationTriangle } from '@primeicons/core/exclamation-triangle';
import { externalLink } from '@primeicons/core/external-link';
import { eye } from '@primeicons/core/eye';
import { eyeSlash } from '@primeicons/core/eye-slash';
import { file } from '@primeicons/core/file';
import { fileEdit } from '@primeicons/core/file-edit';
import { fileExcel } from '@primeicons/core/file-excel';
import { fileExport } from '@primeicons/core/file-export';
import { filePdf } from '@primeicons/core/file-pdf';
import { filter } from '@primeicons/core/filter';
import { gauge } from '@primeicons/core/gauge';
import { globe } from '@primeicons/core/globe';
import { history } from '@primeicons/core/history';
import { home } from '@primeicons/core/home';
import { idCard } from '@primeicons/core/id-card';
import { image } from '@primeicons/core/image';
import { inbox } from '@primeicons/core/inbox';
import { infoCircle } from '@primeicons/core/info-circle';
import { key } from '@primeicons/core/key';
import { list } from '@primeicons/core/list';
import { lock } from '@primeicons/core/lock';
import { map } from '@primeicons/core/map';
import { mapMarker } from '@primeicons/core/map-marker';
import { megaphone } from '@primeicons/core/megaphone';
import { minusCircle } from '@primeicons/core/minus-circle';
import { moneyBill } from '@primeicons/core/money-bill';
import { paperclip } from '@primeicons/core/paperclip';
import { pencil } from '@primeicons/core/pencil';
import { phone } from '@primeicons/core/phone';
import { plus } from '@primeicons/core/plus';
import { plusCircle } from '@primeicons/core/plus-circle';
import { print } from '@primeicons/core/print';
import { qrcode } from '@primeicons/core/qrcode';
import { receipt } from '@primeicons/core/receipt';
import { refresh } from '@primeicons/core/refresh';
import { replay } from '@primeicons/core/replay';
import { search } from '@primeicons/core/search';
import { send } from '@primeicons/core/send';
import { shield } from '@primeicons/core/shield';
import { sidebar } from '@primeicons/core/sidebar';
import { signIn } from '@primeicons/core/sign-in';
import { signOut } from '@primeicons/core/sign-out';
import { slidersH } from '@primeicons/core/sliders-h';
import { sparkles } from '@primeicons/core/sparkles';
import { spinner } from '@primeicons/core/spinner';
import { star } from '@primeicons/core/star';
import { starFill } from '@primeicons/core/star-fill';
import { sun } from '@primeicons/core/sun';
import { table } from '@primeicons/core/table';
import { tablet } from '@primeicons/core/tablet';
import { tag } from '@primeicons/core/tag';
import { ticket } from '@primeicons/core/ticket';
import { times } from '@primeicons/core/times';
import { timesCircle } from '@primeicons/core/times-circle';
import { trash } from '@primeicons/core/trash';
import { undo } from '@primeicons/core/undo';
import { upload } from '@primeicons/core/upload';
import { user } from '@primeicons/core/user';
import { userMinus } from '@primeicons/core/user-minus';
import { userPlus } from '@primeicons/core/user-plus';
import { users } from '@primeicons/core/users';
import { wallet } from '@primeicons/core/wallet';
import { wrench } from '@primeicons/core/wrench';
import type { IconData } from '@primeicons/core/types';

/**
 * Every icon the app draws, bundled together. The library's own `svg[pIcon]` loads
 * each icon as a separate script, which cost 22 to 30 requests on every page.
 * To use another icon, import it here and add it to the map.
 */
export const ICONS = {
  'align-left': alignLeft,
  'arrow-left': arrowLeft,
  'arrow-right': arrowRight,
  'arrow-up': arrowUp,
  'arrow-up-right': arrowUpRight,
  ban,
  bars,
  bell,
  bitcoin,
  bolt,
  book,
  briefcase,
  building,
  'building-columns': buildingColumns,
  calculator,
  calendar,
  'calendar-clock': calendarClock,
  camera,
  car,
  'chart-bar': chartBar,
  'chart-line': chartLine,
  'chart-pie': chartPie,
  check,
  'check-circle': checkCircle,
  'chevron-down': chevronDown,
  'chevron-left': chevronLeft,
  'chevron-right': chevronRight,
  'chevron-up': chevronUp,
  circle,
  clock,
  cog,
  comments,
  copy,
  crown,
  desktop,
  download,
  'ellipsis-v': ellipsisV,
  envelope,
  'exclamation-circle': exclamationCircle,
  'exclamation-triangle': exclamationTriangle,
  'external-link': externalLink,
  eye,
  'eye-slash': eyeSlash,
  file,
  'file-edit': fileEdit,
  'file-excel': fileExcel,
  'file-export': fileExport,
  'file-pdf': filePdf,
  filter,
  gauge,
  globe,
  history,
  home,
  'id-card': idCard,
  image,
  inbox,
  'info-circle': infoCircle,
  key,
  list,
  lock,
  map,
  'map-marker': mapMarker,
  megaphone,
  'minus-circle': minusCircle,
  'money-bill': moneyBill,
  paperclip,
  pencil,
  phone,
  plus,
  'plus-circle': plusCircle,
  print,
  qrcode,
  receipt,
  refresh,
  replay,
  search,
  send,
  shield,
  sidebar,
  'sign-in': signIn,
  'sign-out': signOut,
  'sliders-h': slidersH,
  sparkles,
  spinner,
  star,
  'star-fill': starFill,
  sun,
  table,
  tablet,
  tag,
  ticket,
  times,
  'times-circle': timesCircle,
  trash,
  undo,
  upload,
  user,
  'user-minus': userMinus,
  'user-plus': userPlus,
  users,
  wallet,
  wrench,
} satisfies Record<string, IconData>;

/** The name of an icon in the set, such as 'wallet'. */
export type IconName = keyof typeof ICONS;
