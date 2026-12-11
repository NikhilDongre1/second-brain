import type { Metadata } from 'next';

import { ChatPanel } from '@/components/owner/ChatPanel';
import { PageIntro } from '@/components/owner/PageIntro';

export const metadata: Metadata = {
  title: 'Chat',
};

export default function ChatPage() {
  return (
    <>
      <PageIntro
        eyebrow="Ask & teach"
        title="What should I know?"
        description="Ask your vault a question, or teach it something new. Everything you save stays private until you choose otherwise."
      />
      <ChatPanel />
    </>
  );
}
