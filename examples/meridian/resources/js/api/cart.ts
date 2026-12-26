import axios from 'axios'

const cart = axios.create({ baseURL: '/api/cart' })

export async function getCart() {
  const { data } = await cart.get('/')
  return data
}

export async function addItem(productId: number) {
  const response = await cart.post('items', {
    product_id: productId,
    quantity: 1,
  })

  return response.data.id
}

export function removeItem(id: number) {
  return cart.delete('items/' + id)
}
