'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';

import { apiRequest, describeApiError } from '@/lib/api-client';

import styles from './OwnerNav.module.css';

const links = [
  { href: '/chat', label: 'Chat' },
  { href: '/vault', label: 'Vault' },
  { href: '/review', label: 'Review' },
  { href: '/upload', label: 'Upload' },
  { href: '/api-keys', label: 'API keys' },
];

export function OwnerNav() {
  const pathname = usePathname();
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function signOut(): Promise<void> {
    if (signingOut) {
      return;
    }

    setSigningOut(true);
    setError(null);

    try {
      await apiRequest<{ authenticated: false }>('/api/v1/auth/logout', {
        method: 'POST',
        redirectOnUnauthorized: false,
      });
      router.replace('/login');
    } catch (signOutError) {
      setError(describeApiError(signOutError));
      setSigningOut(false);
    }
  }

  return (
    <header>
      <div className={styles.globalNav}>
        <div className={styles.globalInner}>
          <Link href="/chat" className={styles.brand}>
            Second Brain
          </Link>
          <button
            type="button"
            className={styles.signOut}
            onClick={() => void signOut()}
            disabled={signingOut}
          >
            {signingOut ? 'Signing out…' : 'Sign out'}
          </button>
        </div>
      </div>
      <nav className={styles.subNav} aria-label="Owner workspace">
        <div className={styles.subInner}>
          <p className={`tagline ${styles.subTitle}`}>Owner</p>
          <div className={styles.links}>
            {links.map((link) => {
              const active = pathname === link.href;

              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={`${styles.link} ${active ? styles.active : ''}`}
                  aria-current={active ? 'page' : undefined}
                >
                  {link.label}
                </Link>
              );
            })}
          </div>
        </div>
      </nav>
      {error ? (
        <p className={styles.navError} role="alert">
          {error}
        </p>
      ) : null}
    </header>
  );
}
