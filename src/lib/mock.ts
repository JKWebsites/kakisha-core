import type { Employee, Order } from '@/types'
import { addDays } from './utils'

export const seedEmployees = (): Employee[] => [
  { id: 'e0', full_name: 'დეველოპერი', email: 'dev@demo.local', role: 'developer', active: true, salary_type: 'fixed', salary_value: 0 },
  { id: 'e1', full_name: 'გიორგი კაკრიაშვილი', email: 'manager@demo.local', role: 'manager', active: true, salary_type: 'fixed', salary_value: 0 },
  { id: 'e2', full_name: 'ნინო მამულაშვილი', email: 'nino@demo.local', role: 'specialist', active: true, salary_type: 'percent', salary_value: 20 },
  { id: 'e3', full_name: 'დავით ბერიძე', email: 'davit@demo.local', role: 'specialist', active: true, salary_type: 'fixed', salary_value: 1500 },
]

const o = (
  n: number,
  p: Partial<Order> & Pick<Order, 'name' | 'customer_name' | 'price'>,
): Order => ({
  id: `K-26-${String(n).padStart(4, '0')}`,
  description: '',
  expenses: 0,
  paid: 0,
  salary_percent: 0,
  salary_final: null,
  shipped_at: null,
  started_at: null,
  materials_done: false,
  refund_due: 0,
  refund_done: false,
  currency: 'GEL',
  deadline: null,
  status: 'backlog',
  assigned_to: null,
  notes: '',
  created_at: new Date(Date.now() - n * 9 * 86_400_000).toISOString(),
  ...p,
})

export const seedOrders = (): Order[] =>
  [
  o(1, { name: 'ვებგვერდი', customer_name: 'ლევან გელაშვილი', price: 2400, expenses: 960, paid: 1000, deadline: addDays(-2), status: 'in_progress', assigned_to: 'e2', description: 'კორპორატიული საიტი 5 გვერდით' }),
  o(2, { name: 'ლოგოს დიზაინი', customer_name: 'მარიამ წულაძე', price: 450, expenses: 180, deadline: addDays(2), status: 'review', assigned_to: 'e3' }),
  o(3, { name: 'მობილური აპლიკაცია', customer_name: 'თამარ ხარაიშვილი', price: 5200, expenses: 2080, paid: 2000, currency: 'USD', deadline: addDays(21), status: 'todo', assigned_to: 'e2', notes: 'საჭიროა iOS და Android' }),
  o(4, { name: 'ონლაინ მაღაზია', customer_name: 'ზურაბ ჯანელიძე', price: 3100, expenses: 1240, deadline: addDays(9), status: 'backlog' }),
  o(5, { name: 'SEO ოპტიმიზაცია', customer_name: 'ანა ბოლქვაძე', price: 800, expenses: 320, currency: 'EUR', deadline: addDays(5), status: 'in_progress', assigned_to: 'e3' }),
  o(6, { name: 'ბანერები', customer_name: 'ნიკა ორჯონიკიძე', price: 300, expenses: 120, paid: 300, deadline: addDays(-12), status: 'shipped', assigned_to: 'e3', started_at: new Date(Date.now() - 5.25 * 86_400_000).toISOString(), shipped_at: new Date(Date.now() - 3 * 86_400_000).toISOString() }),
  o(7, { name: 'CRM სისტემა', customer_name: 'ირაკლი შენგელია', price: 7800, expenses: 3120, deadline: addDays(40), status: 'todo', assigned_to: 'e2' }),
  ].map((x) => (x.assigned_to === 'e2' ? { ...x, salary_percent: 20 } : x)) // Nino: 20%
