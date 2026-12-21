import { useEffect, useId, useRef, useState } from 'react'
import { Search } from 'lucide-react'
import { Form } from 'react-router-dom'
import { Dialog } from '../../components/ui/Dialog'

export function SearchBar({ query = '', filters }) {
  const inputId = useId()
  const input = useRef(null)
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)

  useEffect(() => {
    if (open) input.current?.focus()
  }, [open])

  return (
    <>
      <button
        type="button"
        className="shop-search-trigger"
        aria-label="Buka pencarian produk"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        <Search size={19} aria-hidden="true" />
      </button>
      {open && (
        <Dialog
          title="Cari produk"
          onClose={close}
          className="shop-search-dialog"
        >
          <Form
            className="search-bar"
            action="/customer/catalog"
            role="search"
            onSubmit={close}
          >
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
              ref={input}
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
        </Dialog>
      )}
    </>
  )
}
