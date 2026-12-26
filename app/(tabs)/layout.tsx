import { Dock } from '@/components/dock'

export default function TabsLayout({ children }: LayoutProps<'/'>) {
  return (
    <>
      <main className="absolute inset-0 lg:left-56">{children}</main>
      <Dock />
    </>
  )
}
