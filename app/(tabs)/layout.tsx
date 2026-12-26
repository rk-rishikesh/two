import { Dock, Room } from '@/components/dock'

export default function TabsLayout({ children }: LayoutProps<'/'>) {
  return (
    <>
      <Room>{children}</Room>
      <Dock />
    </>
  )
}
