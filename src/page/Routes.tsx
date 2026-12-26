import type { CSSProperties } from 'react'

interface Box {
  x: number
  y: number
  w: number
  h: number
}

interface Layout {
  name: 'wide' | 'tall'
  size: [number, number]
  checkout: Box
  processor: Box
  ends: Box[]
}

/** Side by side on wide screens, top to bottom on phones, where labels need the room. */
const LAYOUTS: Layout[] = [
  {
    name: 'wide',
    size: [1296, 250],
    checkout: { x: 1, y: 88, w: 250, h: 74 },
    processor: { x: 520, y: 78, w: 220, h: 94 },
    ends: [1, 94, 187].map((y) => ({ x: 1045, y, w: 250, h: 62 })),
  },
  {
    name: 'tall',
    size: [350, 270],
    checkout: { x: 95, y: 1, w: 160, h: 48 },
    processor: { x: 95, y: 96, w: 160, h: 60 },
    ends: [1, 121, 241].map((x) => ({ x, y: 221, w: 108, h: 48 })),
  },
]

const middle = (b: Box) => [b.x + b.w / 2, b.y + b.h / 2]

/** The lines out of the processor, without their starting point. */
function route({ name, processor }: Layout, end: Box) {
  const [px, py] = middle(processor)
  const [ex, ey] = middle(end)
  if (name === 'wide') {
    const from = processor.x + processor.w
    const half = (from + end.x) / 2
    return `L ${from} ${py} C ${half} ${py}, ${half} ${ey}, ${end.x} ${ey}`
  }
  const from = processor.y + processor.h
  const half = (from + end.y) / 2
  return `L ${px} ${from} C ${px} ${half}, ${ex} ${half}, ${ex} ${end.y}`
}

/** Checkout, processor and the three routes out of it, with the chosen one lit. */
export function Routes({ ends, chosen }: { ends: string[]; chosen: number }) {
  return LAYOUTS.map((layout) => {
    const { name, size, checkout, processor } = layout
    const [cx, cy] = middle(checkout)
    const [px, py] = middle(processor)
    const node = (box: Box, label: string, look = '') => (
      <g key={label} className={`routes__node ${look}`}>
        <rect x={box.x} y={box.y} width={box.w} height={box.h} rx="8" />
        <text x={middle(box)[0]} y={middle(box)[1]} dy="0.35em">
          {label}
        </text>
      </g>
    )
    return (
      <svg
        key={name}
        className={`routes routes--${name}`}
        viewBox={`0 0 ${size[0]} ${size[1]}`}
        aria-hidden="true"
      >
        <path className="routes__line routes__line--on" d={`M ${cx} ${cy} L ${px} ${py}`} />
        {ends.map((label, i) => (
          <path
            key={label}
            className={i === chosen ? 'routes__line routes__line--on' : 'routes__line'}
            d={`M ${px} ${py} ${route(layout, layout.ends[i])}`}
          />
        ))}
        {/* A new key restarts the animation for each choice. */}
        <circle
          key={chosen}
          className="routes__ball"
          r={name === 'wide' ? 9 : 6}
          style={
            {
              offsetPath: `path("M ${cx} ${cy} L ${px} ${py} ${route(layout, layout.ends[chosen])}")`,
            } as CSSProperties
          }
        />
        {node(checkout, 'Your checkout')}
        {node(processor, 'Foldane', 'routes__node--main')}
        {ends.map((label, i) =>
          node(layout.ends[i], label, i === chosen ? 'routes__node--on' : ''),
        )}
      </svg>
    )
  })
}
