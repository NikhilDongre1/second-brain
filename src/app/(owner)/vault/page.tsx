import type { Metadata } from 'next';

import { PageIntro } from '@/components/owner/PageIntro';
import { VaultBrowser } from '@/components/owner/VaultBrowser';

export const metadata: Metadata = {
  title: 'Vault',
};

export default function VaultPage() {
  return (
    <>
      <PageIntro
        eyebrow="Knowledge"
        title="Your vault"
        description="Every fact and its scores in one place. Public facts can answer through the API; private facts stay inside owner chat."
      />
      <VaultBrowser />
    </>
  );
}
