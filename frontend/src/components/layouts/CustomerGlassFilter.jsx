import { Fragment, useId, useLayoutEffect, useRef } from 'react'

const neutral = 128
const bevelDepth = 15
const refractionStrength = 104
const channels = [
  ['red', 20, '1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0'],
  ['green', 24, '0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0'],
  ['blue', 28, '0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0'],
]

function drawRefractionField(context, width, height, radius) {
  const mapWidth = Math.min(560, Math.ceil(width / 2))
  const mapHeight = Math.ceil(height)
  const bevel = Math.min(bevelDepth, height / 4)
  const field = context.createImageData(mapWidth, mapHeight)

  // Red and green encode inward X and Y offsets along the rounded bevel.
  for (let row = 0; row < mapHeight; row += 1) {
    const y = ((row + 0.5) / mapHeight - 0.5) * height
    const edgeY = Math.abs(y) - height / 2 + radius
    for (let column = 0; column < mapWidth; column += 1) {
      const x = ((column + 0.5) / mapWidth - 0.5) * width
      const edgeX = Math.abs(x) - width / 2 + radius
      const cornerX = Math.max(0, edgeX)
      const cornerY = Math.max(0, edgeY)
      const corner = Math.hypot(cornerX, cornerY)
      const inset = radius - corner - Math.min(0, Math.max(edgeX, edgeY))
      const index = (row * mapWidth + column) * 4
      const bend = refractionStrength * Math.max(0, 1 - inset / bevel) ** 2
      const normalX = corner ? cornerX / corner : Number(edgeX >= edgeY)
      const normalY = corner ? cornerY / corner : Number(edgeY > edgeX)
      field.data[index] =
        inset < 0 ? neutral : neutral - Math.sign(x) * normalX * bend
      field.data[index + 1] =
        inset < 0 ? neutral : neutral - Math.sign(y) * normalY * bend
      field.data[index + 2] = neutral
      field.data[index + 3] = 255
    }
  }

  const canvas = context.canvas
  canvas.width = mapWidth
  canvas.height = mapHeight
  context.putImageData(field, 0, 0)
  return canvas.toDataURL()
}

export function CustomerGlassFilter({ panelRef }) {
  const filterId = useId()
  const fieldRef = useRef(null)

  useLayoutEffect(() => {
    const panel = panelRef.current
    const field = fieldRef.current
    const filter = `url("#${filterId}")`
    // Parsing a URL filter does not guarantee the compositor applies it to a backdrop.
    const chromium = navigator.userAgentData
      ? navigator.userAgentData.brands.some(({ brand }) => brand === 'Chromium')
      : Boolean(window.chrome)

    if (
      !panel ||
      !field ||
      !chromium ||
      !window.CSS?.supports('backdrop-filter', filter)
    ) {
      return
    }

    const context = document.createElement('canvas').getContext('2d')
    if (!context) return

    let timer
    let lastSize

    function syncSize() {
      const { width, height } = panel.getBoundingClientRect()
      field.setAttribute('width', width)
      field.setAttribute('height', height)
      return { width, height }
    }

    function updateField() {
      const { width, height } = syncSize()
      if (!width || !height) return

      const radius = Math.min(
        parseFloat(getComputedStyle(panel).borderTopLeftRadius),
        width / 2,
        height / 2,
      )
      const size = [width, height, radius].map(Math.round).join('x')
      if (size === lastSize) return

      field.setAttribute(
        'href',
        drawRefractionField(context, width, height, radius),
      )
      panel.style.setProperty('--glass-refraction-filter', filter)
      panel.dataset.glassRefraction = 'true'
      lastSize = size
    }

    updateField()
    const observer = new ResizeObserver(() => {
      // Stretch the existing map while the pill morphs, then redraw the exact bevel.
      syncSize()
      clearTimeout(timer)
      timer = setTimeout(updateField, 90)
    })
    observer.observe(panel, { box: 'border-box' })

    return () => {
      observer.disconnect()
      clearTimeout(timer)
      panel.style.removeProperty('--glass-refraction-filter')
      delete panel.dataset.glassRefraction
    }
  }, [filterId, panelRef])

  return (
    <svg
      className="customer-glass-filter"
      width="0"
      height="0"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <filter
          id={filterId}
          x="0%"
          y="0%"
          width="100%"
          height="100%"
          colorInterpolationFilters="sRGB"
        >
          <feImage
            ref={fieldRef}
            preserveAspectRatio="none"
            result="refraction-field"
          />
          {channels.map(([channel, scale, matrix]) => (
            <Fragment key={channel}>
              <feDisplacementMap
                in="SourceGraphic"
                in2="refraction-field"
                scale={scale}
                xChannelSelector="R"
                yChannelSelector="G"
                result={`${channel}-refraction`}
              />
              <feColorMatrix
                in={`${channel}-refraction`}
                type="matrix"
                values={matrix}
                result={channel}
              />
            </Fragment>
          ))}
          <feComposite
            in="red"
            in2="green"
            operator="arithmetic"
            k2="1"
            k3="1"
            result="red-green"
          />
          <feComposite
            in="red-green"
            in2="blue"
            operator="arithmetic"
            k2="1"
            k3="1"
          />
        </filter>
      </defs>
    </svg>
  )
}
