import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { Thread } from '@/components/thread/thread'
import { isNightfolk } from '@/lib/after-dark'
import { getSpirits } from '@/lib/spirits'

export const metadata: Metadata = { title: 'Chat', robots: { index: false } }

export async function generateStaticParams() {
  return (await getSpirits()).map(({ slug }) => ({ slug }))
}

export default function ThreadPage({ params }: PageProps<'/inbox/[slug]'>) {
  return (
    <div className="absolute inset-0 bg-black">
      <Suspense>
        {params.then(async ({ slug }) => {
          // Whether one of the user's own people is really theirs is for the browser to find out.
          const known = /^(?:made|twin|new)-/.test(slug) || isNightfolk(slug) || (await getSpirits()).some((spirit) => spirit.slug === slug)
          return known ? <Thread slug={slug} /> : notFound()
        })}
      </Suspense>
    </div>
  )
}
