import { ChatPanes } from '@/components/inbox/panes'

export default function InboxLayout({ children }: LayoutProps<'/inbox'>) {
  return <ChatPanes>{children}</ChatPanes>
}
