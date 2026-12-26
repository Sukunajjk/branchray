import { useEffect, useState } from 'react'
import { listOrders, cancelOrder } from '../api/orders'

type Order = { id: number; reference: string; status: string }

export function OrderHistory() {
  const [orders, setOrders] = useState<Order[]>([])

  useEffect(() => {
    listOrders().then(setOrders)
  }, [])

  return orders.map((order) => (
    <article key={order.id}>
      <h2>{order.reference}</h2>
      <p>{order.status}</p>
      <button onClick={() => cancelOrder(order.id)}>Cancel</button>
    </article>
  ))
}
