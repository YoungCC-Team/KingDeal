import { useId } from 'react'
import { Search } from 'lucide-react'
import { Form } from 'react-router-dom'

export function SearchBar({ query = '', filters }) {
  const inputId = useId()
  return (
    <Form className="search-bar" action="/customer/catalog" role="search">
      {['category', 'mode', 'sort', 'min', 'max', 'stock', 'bargain'].map(
        (key) =>
          filters?.get(key) ? (
            <input
              key={key}
              type="hidden"
              name={key}
              value={filters.get(key)}
            />
          ) : null,
      )}
      <label className="sr-only" htmlFor={inputId}>
        Cari produk
      </label>
      <input
        key={query}
        name="q"
        id={inputId}
        type="search"
        defaultValue={query}
        placeholder="Cari aksesori, tas, dan lainnya"
      />
      <button type="submit" aria-label="Jalankan pencarian">
        <Search size={19} aria-hidden="true" />
      </button>
    </Form>
  )
}
