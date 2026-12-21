import type { Metadata } from 'next';
import Link from 'next/link';
import {
  Smartphone,
  Monitor,
  Globe,
  Download,
  ExternalLink,
  AlertTriangle,
  ArrowLeft,
  History,
  ShieldCheck,
} from 'lucide-react';
import LandingNavbar from '@/components/landing/LandingNavbar';
import JsonLd from '@/components/seo/JsonLd';
import {
  buildBreadcrumbJsonLd,
  buildPageMetadata,
  buildSoftwareApplicationJsonLd,
  SITE_URL,
} from '@/lib/seo';

export const metadata: Metadata = buildPageMetadata({
  title: 'Download — Android App, VS Code Extension & Web App',
  description:
    'Download the MSDEV Mobile Android APK, MSDEV Tasks VS Code extension (.vsix), or open the MS-DEV Web App in your browser.',
  path: '/download',
  keywords: [
    'ms-dev download',
    'developer project management android app',
    'vs code task management extension',
    'software project management web app',
  ],
});

const WEB_APP_URL = 'https://msdev-eight.vercel.app';
const APK_PATH = '/msdev.apk';
const VSIX_PATH = '/msdev-tasks-1.0.4.vsix';

export default function DownloadPage() {
  const breadcrumb = buildBreadcrumbJsonLd([
    { name: 'Home', path: '/' },
    { name: 'Download', path: '/download' },
  ]);
  const softwareJsonLd = buildSoftwareApplicationJsonLd({
    name: 'MS-DEV Apps & Extensions',
    description:
      'Download MSDEV Mobile for Android, MSDEV Tasks for VS Code, or use the MS-DEV web application.',
    url: `${SITE_URL}/download`,
    operatingSystem: 'Web, Android, VS Code',
  });

  return (
    <div className="lp-page">
      <JsonLd data={breadcrumb} />
      <JsonLd data={softwareJsonLd} />
      <LandingNavbar />

      <main>
        <section className="dl-hero">
          <div className="lp-container">
            <div className="lp-eyebrow">Download Center</div>
            <h1 className="dl-hero-title">Get MSDev on every device you work from</h1>
            <p className="dl-hero-sub">
              Install the Android mobile app, add the VS Code extension for editor sync, or launch
              the full workspace directly in your browser.
            </p>
          </div>
        </section>

        <section className="lp-section" style={{ paddingTop: 56, paddingBottom: 72 }}>
          <div className="lp-container">
            <div className="dl-grid">
              {/* ── Android App Card ── */}
              <article id="android" className="dl-card">
                <div className="dl-card-head">
                  <div style={{ display: 'flex', gap: 14, alignItems: 'flex-start' }}>
                    <span className="lp-icon-box" style={{ width: 44, height: 44 }}>
                      <Smartphone size={21} />
                    </span>
                    <div>
                      <h2 className="dl-card-title">MSDEV Mobile</h2>
                      <p className="dl-card-subtitle">
                        Android companion app built with Flutter for projects, Workboard, chat, and AI task creation.
                      </p>
                    </div>
                  </div>
                  <span className="lp-status lp-status-available">APK</span>
                </div>

                <div className="dl-meta-grid">
                  <div className="dl-meta-item">
                    <div className="dl-meta-label">Version</div>
                    <div className="dl-meta-value">1.1.0 (build 2)</div>
                  </div>
                  <div className="dl-meta-item">
                    <div className="dl-meta-label">File Size</div>
                    <div className="dl-meta-value">63.2 MB</div>
                  </div>
                  <div className="dl-meta-item">
                    <div className="dl-meta-label">Last Updated</div>
                    <div className="dl-meta-value">May 31, 2026</div>
                  </div>
                  <div className="dl-meta-item">
                    <div className="dl-meta-label">Minimum Android</div>
                    <div className="dl-meta-value">Android 5.0 (API 21)*</div>
                  </div>
                </div>

                <div>
                  <a href={APK_PATH} download="msdev.apk" className="lp-btn-primary lp-btn-lg" style={{ width: '100%', justifyContent: 'center' }}>
                    <Download size={17} />
                    Download APK (63.2 MB)
                  </a>
                </div>

                <div className="dl-warning" role="note">
                  <AlertTriangle size={18} style={{ color: '#f59e0b', flexShrink: 0, marginTop: 2 }} />
                  <div>
                    <strong style={{ fontSize: 13 }}>Direct APK Security Notice</strong>
                    <p>
                      Because this APK is distributed directly from MSDev instead of Google Play,
                      Android or Google Play Protect may show an &ldquo;unknown source&rdquo; or
                      &ldquo;File might be harmful&rdquo; warning. Only download it from this
                      official MSDev site, enable <strong>Install unknown apps</strong> solely for
                      your trusted browser or file manager during installation, and turn that
                      permission back off afterward.
                    </p>
                  </div>
                </div>

                <div>
                  <h3 style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-1)', marginBottom: 10 }}>
                    Installation instructions
                  </h3>
                  <ol className="dl-steps">
                    <li>Tap <strong>Download APK</strong> above to save <span className="mono">msdev.apk</span> to your Android device.</li>
                    <li>Open the downloaded file from your browser notifications or Files app.</li>
                    <li>If prompted, open <strong>Settings</strong> and allow <strong>Install unknown apps</strong> only for your trusted browser or file manager.</li>
                    <li>Complete the installation, then disable that permission again for safety.</li>
                    <li>Launch <strong>MSDEV Mobile</strong> and sign in with your Google account.</li>
                  </ol>
                </div>

                <p style={{ fontSize: 11.5, color: 'var(--text-3)', marginTop: 'auto' }}>
                  * Launcher icon configuration sets <span className="mono">min_sdk_android: 21</span>; Gradle delegates <span className="mono">minSdk</span> to the installed Flutter SDK default.
                </p>
              </article>

              {/* ── VS Code Extension Card ── */}
              <article id="vscode" className="dl-card">
                <div className="dl-card-head">
                  <div style={{ display: 'flex', gap: 14, alignItems: 'flex-start' }}>
                    <span className="lp-icon-box" style={{ width: 44, height: 44 }}>
                      <Monitor size={21} />
                    </span>
                    <div>
                      <h2 className="dl-card-title">MSDEV Tasks</h2>
                      <p className="dl-card-subtitle">
                        VS Code extension (<span className="mono">jofrashiva.msdev-tasks</span>) for viewing projects, tasks, and quick actions inside the editor.
                      </p>
                    </div>
                  </div>
                  <span className="lp-status lp-status-available">.VSIX</span>
                </div>

                <div className="dl-meta-grid">
                  <div className="dl-meta-item">
                    <div className="dl-meta-label">Version</div>
                    <div className="dl-meta-value">1.0.4</div>
                  </div>
                  <div className="dl-meta-item">
                    <div className="dl-meta-label">VS Code Compatibility</div>
                    <div className="dl-meta-value">1.85.0 or higher</div>
                  </div>
                  <div className="dl-meta-item">
                    <div className="dl-meta-label">File Size</div>
                    <div className="dl-meta-value">28.5 MB</div>
                  </div>
                  <div className="dl-meta-item">
                    <div className="dl-meta-label">Last Updated</div>
                    <div className="dl-meta-value">May 31, 2026</div>
                  </div>
                </div>

                <div>
                  <a href={VSIX_PATH} download="msdev-tasks-1.0.4.vsix" className="lp-btn-primary lp-btn-lg" style={{ width: '100%', justifyContent: 'center' }}>
                    <Download size={17} />
                    Download .vsix (28.5 MB)
                  </a>
                </div>

                <div className="dl-note">
                  <strong style={{ color: 'var(--text-1)', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <ShieldCheck size={14} style={{ color: 'var(--lp-green, var(--accent))' }} />
                    VS Code Marketplace status
                  </strong>
                  <p style={{ marginTop: 4 }}>
                    A verified public VS Code Marketplace listing URL is not currently configured in
                    this repository. Use the direct <span className="mono">.vsix</span> package above
                    to install manually.
                  </p>
                </div>

                <div>
                  <h3 style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-1)', marginBottom: 10 }}>
                    Manual installation instructions
                  </h3>
                  <ol className="dl-steps">
                    <li>Download <span className="mono">msdev-tasks-1.0.4.vsix</span> using the button above.</li>
                    <li>In VS Code, open the <strong>Extensions</strong> panel (<span className="mono">Ctrl+Shift+X</span> / <span className="mono">Cmd+Shift+X</span>).</li>
                    <li>Click the <strong>⋯</strong> menu at the top-right and choose <strong>Install from VSIX...</strong>, then select the downloaded file.</li>
                    <li>Alternatively, install from a terminal:</li>
                  </ol>
                  <code className="dl-code" style={{ marginTop: 10 }}>
                    code --install-extension msdev-tasks-1.0.4.vsix
                  </code>
                  <p style={{ fontSize: 12.5, color: 'var(--text-3)', marginTop: 10, lineHeight: 1.5 }}>
                    After installing, open VS Code Settings, search for <span className="mono">msdev</span>, and configure your <span className="mono">Web App URL</span> and Firebase project keys to sync tasks.
                  </p>
                </div>
              </article>
            </div>

            {/* ── Web App Access Card ── */}
            <article id="web" className="dl-web-card">
              <div style={{ display: 'flex', alignItems: 'center', gap: 14, maxWidth: 640 }}>
                <span className="lp-icon-box" style={{ width: 46, height: 46 }}>
                  <Globe size={22} />
                </span>
                <div>
                  <h2 style={{ fontSize: 20, fontWeight: 700, color: 'var(--text-1)' }}>MSDev Web App</h2>
                  <p style={{ fontSize: 14, color: 'var(--text-2)', marginTop: 4, lineHeight: 1.55 }}>
                    Access the full organisation workspace, Workboard, Tracker, Analytics, and Client
                    Portal right in your browser—no installation required.
                  </p>
                </div>
              </div>
              <a
                href={WEB_APP_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="lp-btn-secondary lp-btn-lg"
              >
                Open Web App
                <ExternalLink size={16} />
              </a>
            </article>

            {/* ── Current Release Info (#releases) ── */}
            <section id="releases" className="card" style={{ marginTop: 40, padding: 28, scrollMarginTop: 88 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                <History size={18} style={{ color: 'var(--lp-green, var(--accent))' }} />
                <h2 style={{ fontSize: 18, fontWeight: 700, color: 'var(--text-1)' }}>
                  Current Release Information
                </h2>
              </div>
              <p style={{ fontSize: 13.5, color: 'var(--text-2)', marginBottom: 16 }}>
                Verified package versions currently stored in this repository. A separate historical
                changelog document is not yet maintained.
              </p>

              <div className="data-table-wrap">
                <table className="dl-releases-table">
                  <thead>
                    <tr>
                      <th>Package</th>
                      <th>Version</th>
                      <th>Size</th>
                      <th>Last Updated</th>
                      <th>Download</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td style={{ fontWeight: 600, color: 'var(--text-1)' }}>MSDEV Mobile (Android)</td>
                      <td className="mono">1.1.0+2</td>
                      <td>63.2 MB</td>
                      <td>May 31, 2026</td>
                      <td>
                        <a href={APK_PATH} download="msdev.apk" style={{ color: 'var(--lp-green, var(--accent))', fontWeight: 600, textDecoration: 'none' }}>
                          msdev.apk
                        </a>
                      </td>
                    </tr>
                    <tr>
                      <td style={{ fontWeight: 600, color: 'var(--text-1)' }}>MSDEV Tasks (VS Code)</td>
                      <td className="mono">1.0.4</td>
                      <td>28.5 MB</td>
                      <td>May 31, 2026</td>
                      <td>
                        <a href={VSIX_PATH} download="msdev-tasks-1.0.4.vsix" style={{ color: 'var(--lp-green, var(--accent))', fontWeight: 600, textDecoration: 'none' }}>
                          msdev-tasks-1.0.4.vsix
                        </a>
                      </td>
                    </tr>
                    <tr>
                      <td style={{ fontWeight: 600, color: 'var(--text-1)' }}>MSDev Web App</td>
                      <td className="mono">Production</td>
                      <td>Browser</td>
                      <td>Live deployment</td>
                      <td>
                        <a href={WEB_APP_URL} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--lp-green, var(--accent))', fontWeight: 600, textDecoration: 'none' }}>
                          msdev-eight.vercel.app
                        </a>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>

            <div style={{ marginTop: 28 }}>
              <Link href="/" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--text-2)', textDecoration: 'none', fontSize: 13.5, fontWeight: 500 }}>
                <ArrowLeft size={15} /> Back to Home
              </Link>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
