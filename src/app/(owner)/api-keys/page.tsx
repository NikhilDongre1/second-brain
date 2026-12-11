import type { Metadata } from 'next';

import { ApiKeysPanel } from '@/components/owner/ApiKeysPanel';
import { PageIntro } from '@/components/owner/PageIntro';

export const metadata: Metadata = {
  title: 'API keys',
};

export default function ApiKeysPage() {
  return (
    <>
      <PageIntro
        eyebrow="Public access"
        title="API keys"
        description="Create and revoke keys for the public ask endpoint. The full secret is shown once; only a hash is stored."
      />
      <ApiKeysPanel />
    </>
  );
}
