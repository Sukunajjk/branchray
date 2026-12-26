import { useState, type FormEvent } from 'react'
import { createOrder } from '../api/orders'

export function CheckoutForm() {
  const [address, setAddress] = useState('')
  const [message, setMessage] = useState('')

  async function submit(event: FormEvent) {
    event.preventDefault()
    const order = await createOrder(address)
    setMessage('Order confirmed: ' + order.order_number)
  }

  return (
    <form onSubmit={submit}>
      <input
        aria-label="Delivery address"
        value={address}
        onChange={(e) => setAddress(e.target.value)}
        required
      />
      <button type="submit">Place order</button>
      <p role="status">{message}</p>
    </form>
  )
}
