import type { ReactNode } from 'react'

/** What somebody does, written *like this*, in italics. The last one may still be arriving. */
export function acted(text: string): ReactNode {
  return text.split(/(\*[^*\n]+(?:\*|$))/).map((piece, index) =>
    index % 2 ? (
      <em key={index} className="opacity-75">
        {piece.replaceAll('*', '')}
      </em>
    ) : (
      piece
    ),
  )
}
