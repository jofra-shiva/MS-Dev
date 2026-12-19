'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Menu, X, ArrowRight } from 'lucide-react';
import { useAuth } from '@/lib/hooks/useAuth';

const NAV_ITEMS = [
  { label: 'Features', href: '#features' },
  { label: 'AI', href: '#ai' },
  { label: 'Client Portal', href: '#client-portal' },
  { label: 'Security', href: '#security' },
  { label: 'How It Works', href: '#how-it-works' },
];

export default function LandingNavbar() {
  const { user, loading } = useAuth();
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const onResize = () => {
      if (window.innerWidth > 768) setMenuOpen(false);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const isSignedIn = !loading && Boolean(user);

  return (
    <>
      <header className={`lp-navbar${scrolled ? ' scrolled' : ''}`}>
        <div className="lp-container lp-navbar-inner">
          <Link href="#home" className="lp-brand" onClick={() => setMenuOpen(false)}>
            <span className="lp-brand-logo">
              <img src="/logo.png" alt="MSDev logo" width={34} height={34} />
            </span>
            <span className="lp-brand-name">MSDev</span>
          </Link>

          <nav className="lp-nav-links" aria-label="Primary navigation">
            {NAV_ITEMS.map((item) => (
              <a key={item.href} href={item.href} className="lp-nav-link">
                {item.label}
              </a>
            ))}
          </nav>

          <div className="lp-nav-actions">
            {isSignedIn ? (
              <Link href="/dashboard" className="btn btn-primary btn-sm" style={{ padding: '8px 16px', fontSize: 13.5 }}>
                Dashboard
                <ArrowRight size={15} />
              </Link>
            ) : (
              <>
                <Link href="/login" className="btn btn-ghost btn-sm" style={{ padding: '8px 14px', fontSize: 13.5 }}>
                  Login
                </Link>
                <Link href="/login" className="btn btn-primary btn-sm" style={{ padding: '8px 16px', fontSize: 13.5 }}>
                  Get Started
                  <ArrowRight size={15} />
                </Link>
              </>
            )}
          </div>

          <button
            type="button"
            className="lp-mobile-toggle"
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((prev) => !prev)}
          >
            {menuOpen ? <X size={19} /> : <Menu size={19} />}
          </button>
        </div>
      </header>

      {menuOpen && (
        <div className="lp-mobile-menu" role="dialog" aria-label="Mobile navigation">
          {NAV_ITEMS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="lp-mobile-menu-link"
              onClick={() => setMenuOpen(false)}
            >
              {item.label}
            </a>
          ))}
          <div className="lp-mobile-menu-actions">
            {isSignedIn ? (
              <Link
                href="/dashboard"
                className="btn btn-primary"
                style={{ gridColumn: '1 / -1' }}
                onClick={() => setMenuOpen(false)}
              >
                Open Dashboard
                <ArrowRight size={15} />
              </Link>
            ) : (
              <>
                <Link href="/login" className="btn btn-secondary" onClick={() => setMenuOpen(false)}>
                  Login
                </Link>
                <Link href="/login" className="btn btn-primary" onClick={() => setMenuOpen(false)}>
                  Get Started
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
