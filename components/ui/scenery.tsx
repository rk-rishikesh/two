import Image from 'next/image'
import { isPrivate } from '@/components/ui/avatar'

/** A picture filling a panel, dark at the bottom, which is where everything to read and press stands. */
export function Scenery({ src, dim = false }: { src: string; /** Behind a lot to read. */ dim?: boolean }) {
  return (
    <span aria-hidden className="absolute inset-0 overflow-hidden bg-ink">
      <Image src={src} unoptimized={isPrivate(src)} alt="" fill sizes="(max-width: 1023px) 100vw, 460px" className={`camera-in object-cover object-top ${dim ? 'opacity-45 blur-[2px]' : ''}`} />
      <span className="absolute inset-0 bg-gradient-to-t from-black from-12% via-black/65 via-50% to-black/10" />
    </span>
  )
}
