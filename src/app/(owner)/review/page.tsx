import type { Metadata } from 'next';

import { PageIntro } from '@/components/owner/PageIntro';
import { ReviewQueue } from '@/components/owner/ReviewQueue';

export const metadata: Metadata = {
  title: 'Review',
};

export default function ReviewPage() {
  return (
    <>
      <PageIntro
        eyebrow="Quality gate"
        title="Review queue"
        description="Approve, reject, edit, or publish the facts waiting for a decision. Publishing exposes a fact to the public Q&A API."
      />
      <ReviewQueue />
    </>
  );
}
