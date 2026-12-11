import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';

import { getCurrentOwnerSession } from '@/auth/current-owner';
import { LoginForm } from '@/components/owner/LoginForm';
import styles from '@/components/owner/LoginForm.module.css';

export const metadata: Metadata = {
  title: 'Sign in',
};

export default async function LoginPage() {
  const session = await getCurrentOwnerSession();

  if (session) {
    redirect('/chat');
  }

  return (
    <main className={styles.page}>
      <div className={styles.top}>
        <Link href="/" className={styles.brand}>
          Second Brain
        </Link>
      </div>
      <div className={styles.body}>
        <section className={styles.card} aria-labelledby="login-title">
          <header className={styles.cardHeader}>
            <p className="eyebrow">Private access</p>
            <h1 className="display-lg" id="login-title">
              Welcome back.
            </h1>
            <p>Sign in to teach your vault, review what it knows, and manage the public API.</p>
          </header>
          <LoginForm />
        </section>
      </div>
    </main>
  );
}
