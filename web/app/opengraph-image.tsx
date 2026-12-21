import { ImageResponse } from 'next/og';

export const runtime = 'edge';
export const alt = 'MS-DEV – Software Project Management & Team Collaboration Platform';
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = 'image/png';

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '64px 72px',
          background: 'linear-gradient(135deg, #070b16 0%, #0a0f1e 50%, #0d2224 100%)',
          color: '#f0faf7',
          fontFamily: 'sans-serif',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <div
            style={{
              width: 48,
              height: 48,
              borderRadius: 12,
              background: '#34d399',
              color: '#04120c',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 22,
              fontWeight: 900,
            }}
          >
            M
          </div>
          <div style={{ fontSize: 28, fontWeight: 800, letterSpacing: '-0.02em' }}>MS-DEV</div>
          <div
            style={{
              marginLeft: 'auto',
              padding: '8px 18px',
              borderRadius: 999,
              border: '1px solid rgba(52,211,153,0.45)',
              background: 'rgba(52,211,153,0.12)',
              color: '#34d399',
              fontSize: 18,
              fontWeight: 700,
            }}
          >
            Organisation Workspace
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 18, maxWidth: 920 }}>
          <div
            style={{
              fontSize: 60,
              fontWeight: 800,
              lineHeight: 1.08,
              letterSpacing: '-0.03em',
              color: '#ffffff',
            }}
          >
            Software Project Management &amp;{' '}
            <span style={{ color: '#34d399' }}>Team Collaboration</span>
          </div>
          <div style={{ fontSize: 25, lineHeight: 1.4, color: '#94a3b8' }}>
            Projects, Workboard tasks, AI task drafting, GitHub insights, and secure Client Portals
            in one unified platform.
          </div>
        </div>

        <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
          {['Workboard & Tracker', 'AI Task Creation', 'GitHub Integration', 'Client Portal'].map(
            (label) => (
              <div
                key={label}
                style={{
                  padding: '10px 18px',
                  borderRadius: 10,
                  background: 'rgba(19, 31, 53, 0.9)',
                  border: '1px solid rgba(148, 163, 184, 0.2)',
                  color: '#e2e8f0',
                  fontSize: 18,
                  fontWeight: 600,
                }}
              >
                {label}
              </div>
            )
          )}
        </div>
      </div>
    ),
    {
      ...size,
    }
  );
}
