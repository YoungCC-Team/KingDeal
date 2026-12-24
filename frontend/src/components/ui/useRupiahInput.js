import { useLayoutEffect, useRef, useState } from 'react'

const groupInteger = (value) => value.replace(/\B(?=(\d{3})+(?!\d))/g, '.')
const normalizeAmount = (value) =>
  value.replace(/^Rp\s*/i, '').replace(/[.\s]/g, '')

export function useRupiahInput(value, onValueChange) {
  const input = useRef(null)
  const caret = useRef(null)
  const [, commitCaret] = useState(0)
  const digits = String(value ?? '')
  const display = /^\d+$/.test(digits) ? groupInteger(digits) : digits

  useLayoutEffect(() => {
    const element = input.current
    const position = caret.current
    if (!element || position === null || document.activeElement !== element)
      return
    if (position === 0) element.setSelectionRange(0, 0)
    else {
      let seen = 0
      let index = 0
      while (index < element.value.length && seen < position) {
        if (element.value[index] !== '.') seen++
        index++
      }
      element.setSelectionRange(index, index)
    }
    caret.current = null
  })

  function update(event) {
    const field = event.target
    input.current = field
    let amount = normalizeAmount(field.value)
    let position = normalizeAmount(
      field.value.slice(0, field.selectionStart),
    ).length
    if (!/^\d*$/.test(amount)) return
    const inputType = event.nativeEvent?.inputType
    if (
      amount === digits &&
      /^deleteContent(Backward|Forward)$/.test(inputType ?? '')
    ) {
      const removed =
        inputType === 'deleteContentBackward' ? position - 1 : position
      if (removed >= 0 && removed < amount.length) {
        amount = amount.slice(0, removed) + amount.slice(removed + 1)
        position = removed
      }
    }
    caret.current = position
    onValueChange(amount)
    commitCaret((tick) => tick + 1)
  }

  return { inputMode: 'numeric', value: display, onChange: update }
}
