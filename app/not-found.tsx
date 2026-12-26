import Link from 'next/link'

export default function NotFound() {
  return (
    <main className="absolute inset-0 flex flex-col items-center justify-center bg-ink px-8 text-center">
      <h1 className="font-sign text-4xl font-bold">Nothing down this street</h1>
      <p className="mt-3 text-muted">That page isn’t here.</p>
      <Link href="/" className="btn btn-plain mt-7">
        Back to town
      </Link>
    </main>
  )
}
