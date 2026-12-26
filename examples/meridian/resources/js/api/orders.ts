import axios from 'axios'

type Receipt = {
  id: number
  order_number: string
  status: string
  total: number
}

export async function createOrder(address: string) {
  const response = await axios.post<Receipt>('/api/orders', {
    address,
  })

  return response.data
}

export async function listOrders() {
  const { data } = await axios.get('/api/orders')
  return data.data
}

export async function getOrder(id: number) {
  const response = await fetch('/api/orders/' + id)
  return response.json()
}

export function cancelOrder(id: number) {
  return axios.delete('/api/orders/' + id)
}

export function updateNote(id: number, note: string) {
  return axios.patch('/api/orders/' + id, { note })
}
