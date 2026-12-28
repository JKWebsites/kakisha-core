# Architecture

Stack: Vite + React 19 + TypeScript, Tailwind v4, React Router, TanStack Query, supabase-js, dnd-kit, Capacitor 9 (Android wrapper that loads the live site). Backend is Supabase (Postgres, Auth, one Edge Function, pg_cron). With no `VITE_SUPABASE_*` variables the app runs in **demo mode** on localStorage (`src/lib/repo.ts` has a demo twin of every call).

## Roles
| Role | Can do |
|---|---|
| `manager` | Everything: all orders, money, salaries, employees, analytics. |
| `developer` | Manager rights, plus "view as" a specialist (`ViewAsSwitcher`). The owner uses this. |
| `specialist` | Sees own and unassigned orders; may change status (one step) and notes, and claim an order. No money fields. Own analytics via `specialist_report` (counts and own pay only). |

**Worker status:** `profiles.active` (default true; managers set it in the employee dialog). Inactive people are dimmed with a badge on the Employees page and hidden from the order assignee list (unless already assigned to that order). Their orders, salary and history are unchanged. It does **not** block sign-in and does not stop reminders yet.

Specialist limits are enforced in the database by the `restrict_specialist_updates` trigger, not only in the UI. **A new column or status must be added to that trigger.**

## Order statuses
Board flow (kanban columns, one step at a time): `backlog` -> `todo` -> `in_progress` -> `review` ("მონტაჟი") -> `shipped` ("დასრულებული"; hidden from the board after 14 days).
Dead statuses: `cancelled`, `problem`. Managers set them; they are not on the board; `isDead()` in `src/types.ts`. Dead orders drop out of expected income/expenses/salary, home counters, reminders, the specialist report and the worker load bars on the Analytics page (current and period), but stay in lists and the status chart. Inactive workers (`profiles.active = false`) are hidden from each load bar chart unless they have a non-zero value in it.

## Order id
`orders.id` is text like `K-26-0042`: year of the order date, then a counter per year (`order_counters`). The trigger `orders_assign_id` sets it on insert (the client cannot choose it) and `orders_keep_id` refuses any change, so it is unique, never edited and never reused. Child tables (`salary_payments`, `order_entries`, `notifications`) reference it with `on update cascade`. Demo mode mimics it in `nextOrderId` (`src/lib/repo.ts`). Home search matches it. Before migration 023 ids were uuids; the old rows are copied in schema `backup_before_ids` (safe to drop once the owner is sure).

## Dates on an order
- `started_at` = **order date**, the day the order was taken (editable, default today, may be back-dated for old orders). Analytics counts "orders in period" by it (falls back to `created_at`).
- `deadline` = due date. A due date of today shows "ვადა დღეს"; tomorrow is "1 day left".
- `shipped_at` = end date, stamped when the order reaches `shipped`, editable by managers, cleared when it leaves `shipped`.

## Money
Every amount has a currency (GEL/USD/EUR) and totals are always per currency.
- `orders.price`, `orders.expenses` (planned materials), `orders.salary_percent` (locked when assigned), `orders.salary_final` (agreed salary after "close salary"; null means price x percent; reset when the assignee changes).
- `order_entries` (dated log): `income` (client paid; the sum is `paid`), `material` (bought), `refund` (returned to client), `buyout` (money gained from reselling a dead order's goods).
- `salary_payments`: salary handed to a worker (advances and settlement).
- Order flags: `materials_done` (buying finished, rest of the plan stops counting), `refund_done`, `refund_due` (planned refund).

Analytics cards (`src/pages/Analytics.tsx`, helpers in `src/lib/expected.ts`, `salary.ts`, `utils.ts`):
- **Received** = income + buyout - refund, by the day the money moved. **Total expense** = materials + salary paid. **Profit** = received - expense.
- **Outstanding income** = unpaid price of live orders (dead orders excluded).
- **Salary owed** = unpaid salary of live orders: finished part plus upcoming part from unfinished orders, minus payments.
- **Expected expenses** = planned materials minus bought, on unfinished live orders, 0 when `materials_done`.
- **Refund still owed** = `refund_due` minus returned, 0 when `refund_done`.
- **Expected profit** = outstanding income - salary owed - expected expenses - refund owed.

## Capital (`src/pages/Capital.tsx`, logic in `src/lib/capital.ts`)
Manager/developer only (route guard, menu, and RLS on the table). `capital_entries` holds money that belongs to no order: `withdrawal` (family purse etc.), `deposit`, `expense` (rent, utilities, tools, transport), each with a category key (labels in `t.capital.categories`), per currency, no editing (delete and re-enter). The app starts from zero: the owner records one big withdrawal in category `before_app` ("ადრე გახარჯული") for money already spent before the app.
- There is no ledger table or view. `buildLedger` merges `order_entries`, `salary_payments`, `capital_entries` and `debt_entries` in the browser into one signed, dated list (the history on the page).
- **Capital in hand** = income + buyout + deposits - refunds - materials - salary paid - withdrawals - expenses (all time, per currency). **Customer advances** = `paid` on unfinished live orders. **Safe to withdraw** = capital - all unpaid salary (finished orders and the upcoming part of unfinished ones) - refunds still owed - expected materials - the first expected payment of each debt (not the whole debt, see Debts). Money still to be received is not counted.
- Period part: **income** = sum of all incoming ledger rows in the period (client payments, buyouts, deposits); **outcome** = sum of all outgoing rows (materials, salary, refunds, general expenses, withdrawals). It is a plain total of known transactions, not profit.
- The history list is paged, 20 rows per page.

### Debts (cards, credit lines, loans; page `src/pages/Credit.tsx` at `/credit`, `src/components/Debts.tsx`, `src/lib/debts.ts`)
Tables `debts` (name, kind card/credit_line/loan/other, currency, optional limit, active) and `debt_entries` (kind `draw` money received, `repayment` principal paid back, `fee` interest/fees paid, `opening` balance owed before the app). Manager-only, RLS, entries are deleted not edited. **Owed** = draws + opening + everything "paid with" the debt - repayments (`debtBalances`); **available credit** = limit - owed.
- **Adding**: every kind except `loan` needs a limit, and the limit is not debt until it is drawn (button "ლიმიტის ათვისება", a `draw` entry; a draw above the available limit is refused in the UI). A `loan` has no limit: its amount is saved as a `draw` together with the debt (`repo.saveDebt`). The amount may be left empty for a loan taken before the app, which is then recorded as `opening`. Debts saved before this rule may have no limit, and an old loan may carry one; both still work.
- "Paid with": `order_entries` (material only), `salary_payments` and `capital_entries` (expense only) have an optional `debt_id` (DB checks enforce the kinds and a trigger enforces matching currency). A row with `debt_id` does NOT move cash (`noCash` in the ledger, excluded from capital in hand and from the period income/outcome), it only raises what is owed. It still counts as a cost for order profit and Analytics. The `PaidWith` select is hidden until an active debt in that currency exists.
- A draw adds cash (+capital, +owed), a repayment removes cash (-capital, -owed), a fee removes cash only, opening changes only the owed balance. **Safe to withdraw** subtracts only the first pending payment of each debt (`dueReserve` in `src/lib/due.ts`: the oldest unsettled one, however far ahead; a repayment is ignored while nothing is owed, a fee is not). Debts with no planned payment or no known amount subtract nothing and are counted in a note on the card; a fourth card "დავალიანება" appears when anything is owed.
- The Credit page (menu label "კრედიტი", page title "ბარათები და სესხები") lists the debts and their own history (`LedgerHistory`, shared with Capital, filterable by debt). Capital keeps the "დავალიანება" card, which links to it. Menu labels must stay short: the owner uses 1.5x text, and nav items wrap safely (`min-w-0`, icon `shrink-0`).
- **Planned payments** (migration 027, `src/lib/due.ts`, `src/components/Upcoming.tsx`): a debt can carry a repeating rule (`due_day`, optional `due_amount`/`due_kind`/`due_note`, `due_from` = start date) and one-off planned rows in `debt_schedule` (amount required, "repeat monthly N times" makes N rows). `upcomingDue` computes pending items: open planned rows plus, per rule, unsettled dates from the last ~3 months and the next 3 (day 31 becomes the month's last day). `debt_schedule` rows with `recurring = true` only remember a paid or skipped date. Paying calls the RPC `pay_debt_due` (creates the `debt_entries` row and links it in one step); deleting the entry sets `entry_id` null, so the item is pending again. Skipping marks it. The Credit list shows only the closest pending item per debt (the next one appears after paying or skipping). Capital shows "due in 30 days" per currency: known amounts summed, unknown ones counted separately. No push reminders yet.
- Not tracked on purpose: interest accrual, payment schedules, due dates.

## Paging
Long lists are paged with `usePaging` (`src/lib/usePaging.ts`, resets to page 1 when its key changes, scrolls the list top into view) and the `Pager` component in `ui.tsx`. Used on the Home order list (12 per page; the key is the search text and status filter) and the Capital history (20 per page). The Kanban board is not paged. The scroll target block (Capital: the history title and rows; Home: the search and filter row) carries the class `scroll-below-status` (`src/index.css`), which keeps it below the white strip drawn over the phone's status bar (`body::before`, height = safe-area inset). A plain scroll margin is not enough in the Android app: the first row would sit half under the status bar. The browser has no inset, so test this by faking the strip height.

## Motion
Short CSS animations only (free, no library): classes `anim-fade`, `anim-fade-up`, `anim-sheet`, `anim-drawer-in/out`, `anim-fade-out` in `src/index.css`, all inside `@media (prefers-reduced-motion: no-preference)`, so people who turned animations off get none. Used for: page (route) fade (`main` is keyed by path), list fade-up when the page of a paged list changes, dialogs (fade + slide up), the phone menu drawer (slides in; stays mounted ~200 ms to slide out), hint popups, and a press-down scale on buttons and nav links. Paging scrolls with `behavior: 'smooth'` (`src/lib/motion.ts` `reducedMotion()` switches it off). A PC or browser set to reduce motion shows none of this, so to test it fake the media query (override `matchMedia` and copy the rules out of the media block).

## Dropdowns
`Select` in `ui.tsx` is our own dropdown (a centred card on every screen size), not the system picker. It keeps the native API: `value`, `onChange(e)` with `e.target.value`, `<option>` children (also in fragments), `disabled`, `aria-label`. It registers with `backLayer`. No `required`, `name` or form submission support: use state.

## Navigation
The phone header (menu, logo, bell) is `sticky top-0` like the bottom bar; `scroll-below-status` includes its height in the scroll margin. Main pages (Home, Analytics, Kanban) are in the sidebar and the phone bottom bar. Management pages (Capital, Credit, Employees) are in the sidebar and, on phones, in a menu drawer (hamburger in the top bar, managers and developer only; specialists see neither the button nor the pages). The drawer is a back-button layer; its links navigate after a short delay because closing a layer rewinds history (`goFromMenu` in `Layout.tsx`).

## Tables (see `supabase/schema.sql`, append-only history)
`profiles` (`active` = worker status), `orders`, `salary_agreements`, `salary_payments`, `order_entries`, `capital_entries`, `push_tokens`, `reminder_runs`, `notifications`. Row security is on; the guard triggers also keep `paid`, `shipped_at` and similar fields consistent. Migrations are numbered in `supabase/migrations/`.

## Notifications
- Edge Function `supabase/functions/send-reminders`, called daily at 10:00 Tbilisi time by pg_cron. Reminds 7, 3, 2, 1 days before, on the due day, then daily while overdue. One push per person (worker plus managers/developer; unassigned orders go to managers only). Skips `shipped` and dead orders. Also writes `notifications` rows (read by the bell page, deleted 30 days after reading).
- The bell page colours each entry by urgency on the day it was sent (days from that day to the order's deadline): calm 4+ days (neutral), orange 2-3, red 0-1, dark red overdue. Finished or dead orders stay neutral (`toneOf` in `src/pages/Notifications.tsx`).
- Phones register an FCM token on sign-in (`src/lib/push.ts`, `register_push_token`). Firebase project `kakisha-core`; the service-account key is a Supabase secret (`FCM_SERVICE_ACCOUNT`) that only the owner handles.

## Android
Capacitor loads the develop site (`capacitor.config.ts`, server url). Web changes need no new APK; native plugin changes do (push notifications, `@capacitor/app` for the back button, `src/lib/nativeBack.ts`). Dialogs register with `src/lib/backLayer.ts` so the back button closes them.

## Logo
Icon: a K folded from three steel plates with an amber weld seam, on the indigo gradient (`public/favicon.svg`, `assets/icon-*.svg`, `LogoMark` in `src/components/Logo.tsx`). Wordmark: `KAKISHA` in angular strokes, first K in brand indigo (`Logo`, `assets/wordmark.svg`, splash). Keep these in step. Android launcher icons and splash are generated from `assets/` with `npx capacitor-assets generate --android` (it also reformats `AndroidManifest.xml`; revert that file), then a new APK is needed. Old ideas are kept in `assets/logo-ideas/`.

## Source map
`src/pages` screens; `src/components` shared UI (`OrderDialog`, `OrderEntries`, `RefundBuyout`, `SalaryPayments`, `ui.tsx` incl. `HintButton`, the (i) button that shows a card's explanation in a small popup; use it instead of inline hint text on new cards); `src/lib` logic (`repo.ts` data access incl. demo twin, `hooks.ts` queries, `strings.ts` all Georgian text, `mock.ts` demo data).
