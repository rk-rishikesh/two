import { SUPPORT_LINES } from '@/lib/safety/messages'

/** Shown in place of a reply when someone may be in danger. */
export function SupportCard({ message }: { message: string }) {
  return (
    <section aria-label="Support" className="rounded-2xl border border-chat/40 bg-chat/10 p-4">
      <p className="text-[0.9375rem] leading-relaxed">{message}</p>
      <ul className="mt-3 space-y-2">
        {SUPPORT_LINES.map((line) => (
          <li key={line.where}>
            <a href={line.href} className="flex items-baseline justify-between gap-3 rounded-xl bg-black/35 px-3 py-2.5">
              <span className="text-sm text-muted">{line.where}</span>
              <span className="text-right font-semibold">{line.how}</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  )
}
