import { Form, Link } from 'react-router-dom'
import { Button, Input } from '../../components/ui/controls'
import { CATALOG_PATH } from './catalogQuery'

export function CatalogFilters({
  categories,
  filters,
  resetLink,
  prefix,
  onApply,
}) {
  return (
    <Form
      className="catalog-refinements"
      action={CATALOG_PATH}
      onSubmit={onApply}
    >
      {filters.query && <input type="hidden" name="q" value={filters.query} />}
      {filters.mode === 'wholesale' && (
        <input type="hidden" name="mode" value="wholesale" />
      )}
      {filters.sort !== 'featured' && (
        <input type="hidden" name="sort" value={filters.sort} />
      )}
      <fieldset>
        <legend>Kategori</legend>
        <div className="catalog-filter-options">
          {[{ slug: '', name: 'Semua kategori' }, ...categories].map(
            ({ slug, name }) => (
              <label className="catalog-option" key={slug}>
                <input
                  type="radio"
                  name="category"
                  value={slug}
                  defaultChecked={slug === (filters.category?.slug ?? '')}
                />
                {name}
              </label>
            ),
          )}
        </div>
      </fieldset>
      <fieldset>
        <legend>Harga (Rp)</legend>
        <div className="catalog-price-fields">
          <Input
            id={prefix + '-min'}
            label="Minimum"
            name="min"
            type="number"
            min="0"
            defaultValue={filters.minPrice ?? ''}
          />
          <Input
            id={prefix + '-max'}
            label="Maksimum"
            name="max"
            type="number"
            min="0"
            defaultValue={filters.maxPrice ?? ''}
          />
        </div>
      </fieldset>
      <fieldset>
        <legend>Pilihan produk</legend>
        <div className="catalog-filter-options">
          <label className="catalog-option">
            <input
              type="checkbox"
              name="stock"
              value="1"
              defaultChecked={filters.inStock}
            />{' '}
            Stok tersedia
          </label>
          <label className="catalog-option">
            <input
              type="checkbox"
              name="bargain"
              value="1"
              defaultChecked={filters.negotiable}
            />{' '}
            Bisa ditawar
          </label>
        </div>
      </fieldset>
      <div className="catalog-filter-actions">
        <Button type="submit" variant="primary">
          Terapkan filter
        </Button>
        <Link to={resetLink} onClick={onApply}>
          Atur ulang
        </Link>
      </div>
    </Form>
  )
}
