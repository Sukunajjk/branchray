import { useEffect, useState } from 'react'
import axios from 'axios'

export function Catalog() {
  const [names, setNames] = useState<string[]>([])

  useEffect(() => {
    axios.get('/api/products').then(({ data }) => {
      setNames(data.items.map((item: { name: string }) => item.name))
    })
  }, [])

  return <ul>{names.map((name) => <li key={name}>{name}</li>)}</ul>
}
