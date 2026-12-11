import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';

import { getCurrentOwnerSession } from '@/auth/current-owner';
import { OwnerNav } from '@/components/owner/OwnerNav';
import navStyles from '@/components/owner/OwnerNav.module.css';

export default async function OwnerLayout({ children }: { children: ReactNode }) {
  const session = await getCurrentOwnerSession();

  if (!session) {
    redirect('/login');
  }

  return (
    <div className={navStyles.shell}>
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <OwnerNav />
      <main id="main-content" className={navStyles.main} tabIndex={-1}>
        {children}
      </main>
    </div>
  );
}
