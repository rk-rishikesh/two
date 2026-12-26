import Image from 'next/image'

/** The town, as a painting. The places in lib/town.ts are where they are in it. At night it goes dark and only its lamps and windows stay lit. */
export function Island() {
  return (
    <>
      <Image src="/media/town/island.webp" alt="" fill unoptimized loading="eager" fetchPriority="high" draggable={false} className="island pointer-events-none object-fill" />
      <Image src="/media/town/island-lights.webp" alt="" fill unoptimized loading="eager" draggable={false} className="island-lights pointer-events-none object-fill" />
    </>
  )
}
