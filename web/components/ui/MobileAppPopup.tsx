'use client';

import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

export default function MobileAppPopup() {
  const [show, setShow] = useState(false);

  useEffect(() => {
    // Only show on mobile screens
    if (window.innerWidth > 768) return;

    const hasSeenPopup = localStorage.getItem('mobileAppPopupSeen');
    
    if (!hasSeenPopup) {
      // Small delay for better UX
      const timer = setTimeout(() => {
        setShow(true);
      }, 1500);
      return () => clearTimeout(timer);
    }
  }, []);

  const handleClose = () => {
    setShow(false);
    localStorage.setItem('mobileAppPopupSeen', 'true');
  };

  const handleDownload = () => {
    localStorage.setItem('mobileAppPopupSeen', 'true');
    window.location.href = '/msdev.apk';
    setShow(false);
  };

  return (
    <AnimatePresence>
      {show && (
        <div className="modal-overlay" style={{ zIndex: 9999, alignItems: 'flex-end', padding: 12 }}>
          <motion.div
            initial={{ opacity: 0, y: 50, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.95 }}
            transition={{ duration: 0.4, type: 'spring', bounce: 0.4 }}
            className="modal"
            style={{
              width: '100%',
              maxWidth: 500,
              padding: '24px 20px',
              display: 'flex',
              flexDirection: 'column',
              gap: 20,
              background: 'var(--bg-card)',
              border: '1px solid var(--border)',
              borderRadius: 24,
              boxShadow: '0 20px 60px rgba(0,0,0,0.6)',
              margin: 0
            }}
          >
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 16 }}>
              <div style={{ width: 52, height: 52, borderRadius: 14, background: 'linear-gradient(135deg, var(--accent) 0%, var(--accent-2) 100%)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 28, boxShadow: '0 8px 16px rgba(83, 189, 235, 0.3)', flexShrink: 0 }}>
                📱
              </div>
              <div style={{ flex: 1, paddingTop: 2 }}>
                <h3 style={{ fontSize: 17, fontWeight: 800, color: 'var(--text-1)', margin: '0 0 6px 0', letterSpacing: '-0.01em' }}>
                  Get the Android App!
                </h3>
                <p style={{ fontSize: 13.5, color: 'var(--text-2)', margin: 0, lineHeight: 1.5 }}>
                  Did you know we have a dedicated Android app? Switch to the app for a faster native experience, or continue using the web version.
                </p>
              </div>
            </div>
            
            <div style={{ display: 'flex', gap: 12, marginTop: 4 }}>
              <button
                onClick={handleClose}
                className="btn btn-secondary"
                style={{ flex: 1, padding: '12px 0', fontSize: 13, fontWeight: 700, borderRadius: 12, display: 'flex', justifyContent: 'center' }}
              >
                Continue in Web
              </button>
              <a
                href="/msdev.apk"
                download
                onClick={() => {
                  localStorage.setItem('mobileAppPopupSeen', 'true');
                  setShow(false);
                }}
                className="btn btn-primary shadow-lg"
                style={{ flex: 1, padding: '12px 0', fontSize: 13, fontWeight: 700, borderRadius: 12, display: 'flex', justifyContent: 'center', textDecoration: 'none', color: '#fff' }}
              >
                Use Android App
              </a>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
