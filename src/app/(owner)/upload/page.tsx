import type { Metadata } from 'next';

import { PageIntro } from '@/components/owner/PageIntro';
import { UploadPanel } from '@/components/owner/UploadPanel';

export const metadata: Metadata = {
  title: 'Upload',
};

export default function UploadPage() {
  return (
    <>
      <PageIntro
        eyebrow="Documents"
        title="Upload a document"
        description="Turn a PDF, DOCX, or TXT file into reviewable facts. Processing stays small by handling one chunk per request."
      />
      <UploadPanel />
    </>
  );
}
