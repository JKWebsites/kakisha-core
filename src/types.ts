export type Status = 'backlog' | 'todo' | 'in_progress' | 'review' | 'shipped'
export type Currency = 'GEL' | 'USD' | 'EUR'
export type Role = 'manager' | 'specialist' | 'developer'

export const STATUSES: Status[] = [
  'backlog',
  'todo',
  'in_progress',
  'review',
  'shipped',
]
export const CURRENCIES: Currency[] = ['GEL', 'USD', 'EUR']

export interface Order {
  id: string
  name: string
  customer_name: string
  description: string
  price: number
  expenses: number // consumables, same currency as price
  /** Percent of price paid to the assignee, locked in when assigned (0 = none). */
  salary_percent: number
  currency: Currency
  deadline: string | null // YYYY-MM-DD
  status: Status
  assigned_to: string | null
  notes: string
  created_at: string
}

export type OrderInput = Omit<Order, 'id' | 'created_at'>

export type SalaryType = 'fixed' | 'percent'

export interface Employee {
  id: string
  full_name: string
  email: string
  role: Role
  /** Agreed pay. fixed = monthly amount (GEL); percent = share of each order's price. Managers only. */
  salary_type: SalaryType
  salary_value: number
}
