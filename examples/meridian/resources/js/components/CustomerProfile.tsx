import { useEffect, useState } from 'react'
import axios from 'axios'

export function CustomerProfile() {
  const [name, setName] = useState('')

  useEffect(() => {
    axios.get('/api/customers/me').then(({ data }) => setName(data.name))
  }, [])

  async function save() {
    const { data } = await axios.put('/api/customers/me', { name })
    setName(data.name)
  }

  return (
    <section>
      <input value={name} onChange={(e) => setName(e.target.value)} />
      <button onClick={save}>Save name</button>
    </section>
  )
}
