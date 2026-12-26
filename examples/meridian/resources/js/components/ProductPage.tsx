import { useEffect, useState } from 'react'
import { addItem } from '../api/cart'

export function ProductPage({ id }: { id: number }) {
  const [title, setTitle] = useState('')

  useEffect(() => {
    fetch('/api/products/' + id)
      .then((response) => response.json())
      .then((product) => setTitle(product.name))
  }, [id])

  return (
    <article>
      <h1>{title}</h1>
      <button onClick={() => addItem(id)}>Add to cart</button>
    </article>
  )
}
