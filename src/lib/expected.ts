import { isDead, type Currency, type Order, type OrderEntry } from '@/types'
import { sumAmounts } from './salary'

/**
 * Materials still to be bought: planned amount minus what was already bought, for unfinished
 * orders whose purchases are not marked as complete.
 */
export const expectedExpensesLeft = (orders: Order[], entries: OrderEntry[]) =>
  sumAmounts(
    orders
      .filter((o) => o.status !== 'shipped' && !isDead(o.status) && !o.materials_done)
      .map((o) => {
        const spent = entries
          .filter((e) => e.order_id === o.id && e.kind === 'material')
          .reduce((s, e) => s + e.amount, 0)
        return { currency: o.currency, amount: Math.max(0, o.expenses - spent) }
      })
      .filter((x) => x.amount > 0),
  )

const sumKind = (entries: OrderEntry[], orderId: string, kind: OrderEntry['kind']) =>
  entries.filter((e) => e.order_id === orderId && e.kind === kind).reduce((s, e) => s + e.amount, 0)

/** Refund/buyout of one cancelled or problem order: planned, done and still left. */
export const deadMoney = (order: Order, entries: OrderEntry[]) => {
  const refunded = sumKind(entries, order.id, 'refund')
  const bought = sumKind(entries, order.id, 'buyout')
  return {
    refunded,
    bought,
    refundLeft: Math.max(0, order.refund_due - refunded),
    buyoutLeft: Math.max(0, order.buyout_due - bought),
  }
}

/** Still to return to clients and still to gain from buyouts, per currency, over dead orders. */
export const deadMoneyLeft = (orders: Order[], entries: OrderEntry[]) =>
  (['GEL', 'USD', 'EUR'] as Currency[]).map((currency) => {
    const rows = orders.filter((o) => isDead(o.status) && o.currency === currency).map((o) => deadMoney(o, entries))
    return {
      currency,
      refundLeft: rows.reduce((s, r) => s + r.refundLeft, 0),
      buyoutLeft: rows.reduce((s, r) => s + r.buyoutLeft, 0),
    }
  })
