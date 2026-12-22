const validPrice = (value) => Number.isSafeInteger(value) && value > 0

export function supportsWholesale(product) {
  return product.unit === 'pcs'
}

export function unitProfit(cost, price) {
  if (!validPrice(cost) || !validPrice(price)) return null
  const grossProfit = price - cost
  return { grossProfit, margin: grossProfit / price }
}

export function productPriceErrors(product, rules) {
  const errors = {}
  const { costPrice, retailPrice } = product
  if (!validPrice(costPrice))
    errors.costPrice = 'Harga modal harus berupa bilangan bulat lebih dari Rp0.'
  const modes = supportsWholesale(product)
    ? ['retail', 'wholesale']
    : ['retail']

  for (const mode of modes) {
    const key = mode + 'Price'
    const price = product[key]
    if (!validPrice(price))
      errors[key] = 'Isi harga jual dengan bilangan bulat lebih dari Rp0.'
    else if (price < costPrice)
      errors[key] = 'Harga jual tidak boleh lebih rendah dari harga modal.'
    else if (
      mode === 'wholesale' &&
      validPrice(retailPrice) &&
      price > retailPrice
    ) {
      errors[key] = 'Harga grosir tidak boleh melebihi harga eceran.'
    }

    if (!rules?.enabled) continue
    const { minimumPrice, autoAcceptPrice } = rules[mode] ?? {}
    if (!validPrice(minimumPrice))
      errors[mode + '-minimum'] =
        'Isi harga minimum tawar dengan nominal yang valid.'
    else if (minimumPrice < costPrice)
      errors[mode + '-minimum'] =
        'Harga minimum tawar tidak boleh lebih rendah dari harga modal.'
    else if (validPrice(autoAcceptPrice) && minimumPrice > autoAcceptPrice)
      errors[mode + '-minimum'] =
        'Harga minimum tawar tidak boleh melebihi ambang penerimaan otomatis.'

    if (
      !validPrice(autoAcceptPrice) ||
      autoAcceptPrice < minimumPrice ||
      (validPrice(price) && autoAcceptPrice > price)
    ) {
      errors[mode + '-auto'] =
        'Ambang penerimaan otomatis harus berada di antara harga minimum dan harga jual.'
    }
  }
  return errors
}

export function isAvailableProduct(product, categories) {
  return (
    product.status === 'active' &&
    categories.some(
      ({ id, status }) => id === product.categoryId && status !== 'inactive',
    )
  )
}
