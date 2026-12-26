import { useState } from 'react'
import { createOrder } from '../api/orders'

export function QuickBuyButton({ address }: { address: string }) {
  const [receipt, setReceipt] = useState('')

  async function purchase() {
    const { order_number, total } = await createOrder(address)
    setReceipt('Receipt ' + order_number + ' · $' + (total / 100).toFixed(2))
  }

  return (
    <button onClick={purchase}>
      {receipt || 'Buy now'}
    </button>
  )
}
