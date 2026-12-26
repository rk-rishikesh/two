import { Dock } from '@/components/dock'

export default function TabsLayout({ children }: LayoutProps<'/'>) {
  return (
    <>
      <main className="absolute inset-0">{children}</main>
      <Dock />
    </>
  )
}
