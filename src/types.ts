export type Status = 'backlog' | 'todo' | 'in_progress' | 'review' | 'shipped' | 'cancelled' | 'problem'
export type Currency = 'GEL' | 'USD' | 'EUR'
export type Role = 'manager' | 'specialist' | 'developer'

/** The working flow: kanban columns, one step at a time. */
export const BOARD_STATUSES: Status[] = ['backlog', 'todo', 'in_progress', 'review', 'shipped']
/** Every status, for selects, filters and charts. */
export const STATUSES: Status[] = [...BOARD_STATUSES, 'cancelled', 'problem']
/** Cancelled or problem: no longer expected income, expenses or salary; kept out of counters. */
export const isDead = (status: Status) => status === 'cancelled' || status === 'problem'
export const CURRENCIES: Currency[] = ['GEL', 'USD', 'EUR']

export interface Order {
  id: string
  name: string
  customer_name: string
  description: string
  price: number
  expenses: number // consumables, same currency as price
  paid: number // money already received, same currency as price
  /** Percent of price paid to the assignee, locked in when assigned (0 = none). */
  salary_percent: number
  /** Agreed final salary once "closed"; null = price x salary_percent. */
  salary_final: number | null
  currency: Currency
  deadline: string | null // YYYY-MM-DD
  status: Status
  assigned_to: string | null
  notes: string
  created_at: string
  /** When it reached "shipped" (set by the database); the kanban hides it after 14 days. */
  shipped_at: string | null
  /** When work began; set by the database, null if never tracked. */
  started_at: string | null
  /** All materials of the order are bought (real spending may differ from the plan). */
  materials_done: boolean
  /** Money to return to the client (cancelled/problem orders), like planned materials. */
  refund_due: number
  /** Everything due was returned (the rest stops counting as expected). */
  refund_done: boolean
}

/** paid is not typed in: it is the sum of the order's income entries. */
export type OrderInput = Omit<Order, 'id' | 'created_at' | 'shipped_at' | 'paid' | 'salary_final' | 'materials_done' | 'refund_done'> & {
  /** Only sent when a manager edits the end date of a finished order. */
  shipped_at?: string | null
}

export type SalaryType = 'fixed' | 'percent'

/** Salary actually handed to a worker for an order: an advance or the settlement. */
export interface SalaryPayment {
  id: string
  order_id: string
  employee_id: string
  amount: number
  currency: Currency
  note: string
  paid_on: string
  /** set when paid with a debt (card, loan): cash is not touched */
  debt_id?: string | null
  created_at: string
}

export type PaymentInput = Omit<SalaryPayment, 'id' | 'created_at'>

export type EntryKind = 'income' | 'material' | 'refund' | 'buyout'

/** Dated money movement of an order: received from the client, or spent on materials. */
export interface OrderEntry {
  id: string
  order_id: string
  kind: EntryKind
  amount: number
  currency: Currency
  note: string
  paid_on: string
  /** set when paid with a debt (material only): cash is not touched */
  debt_id?: string | null
  created_at: string
}

/** In-app notification (for now: deadline reminders written by the daily function). */
export interface AppNotification {
  id: string
  user_id: string
  order_id: string | null
  title: string
  body: string
  created_at: string
  read_at: string | null
}

export type EntryInput = Omit<OrderEntry, 'id' | 'created_at'>

export type CapitalKind = 'withdrawal' | 'deposit' | 'expense'

/** Money movement of the business that belongs to no order: owner withdrawals/deposits, general costs. */
export interface CapitalEntry {
  id: string
  kind: CapitalKind
  amount: number
  currency: Currency
  /** key of `t.capital.categories[kind]`; empty for deposits */
  category: string
  note: string
  entry_date: string
  /** set when a general expense was paid with a debt: cash is not touched */
  debt_id?: string | null
  created_at: string
}

export type CapitalInput = Omit<CapitalEntry, 'id' | 'created_at'>

/** Specialist's own analytics. The team part carries order counts only (no money). */
export interface SpecialistReport {
  team: { id: string; name: string; total: number; done: number }[]
  /** Percent pay on shipped orders in the period, per currency. */
  earned: { currency: Currency; amount: number }[]
  /** Percent pay still to come from unfinished orders, per currency. */
  pending: { currency: Currency; amount: number }[]
  active: number
  overdue: number
  agreement: { type: SalaryType; value: number } | null
}

export interface Employee {
  id: string
  full_name: string
  email: string
  role: Role
  /** false = no longer works here: hidden from the assignee list, kept in history. */
  active: boolean
  /** Agreed pay. fixed = monthly amount (GEL); percent = share of each order's price. Managers only. */
  salary_type: SalaryType
  salary_value: number
}

export type DebtKind = 'card' | 'credit_line' | 'loan' | 'other'

/** A card, credit line or loan. Owed amount is worked out from its entries (`src/lib/debts.ts`). */
export interface Debt {
  id: string
  name: string
  kind: DebtKind
  currency: Currency
  credit_limit: number | null
  /** false = closed: hidden once nothing is owed */
  active: boolean
  /** repeating payment rule: every month on this day; amount optional (unknown is fine) */
  due_day: number | null
  due_amount: number | null
  due_kind: DueKind
  /** the rule applies from this date on */
  due_from: string | null
  due_note: string
  created_at: string
}

export type DebtInput = Omit<Debt, 'id' | 'created_at'>

export type DueKind = 'repayment' | 'fee'

/** One-off planned payment, or (recurring) the memory of a paid/skipped date of the repeating rule. */
export interface DebtScheduleRow {
  id: string
  debt_id: string
  due_date: string
  amount: number | null
  kind: DueKind
  note: string
  recurring: boolean
  skipped: boolean
  entry_id: string | null
  created_at: string
}

export type DebtScheduleInput = Omit<DebtScheduleRow, 'id' | 'created_at'>

/** draw = money received, repayment = principal paid back, fee = interest/fees paid, opening = balance owed before the app */
export type DebtEntryKind = 'draw' | 'repayment' | 'fee' | 'opening'

export interface DebtEntry {
  id: string
  debt_id: string
  kind: DebtEntryKind
  amount: number
  note: string
  entry_date: string
  created_at: string
}

export type DebtEntryInput = Omit<DebtEntry, 'id' | 'created_at'>
