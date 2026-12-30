import './globals.css'
import { Plus_Jakarta_Sans } from 'next/font/google'
import PwaInstaller from '@/components/PwaInstaller'
import { UIProvider } from '@/lib/UIContext'
import TopBarContainer from '@/components/TopBarContainer'
import ThemeColorSync from '@/components/ThemeColorSync'
import NativeBackButton from '@/components/NativeBackButton'
import NativeFeedbackProvider from '@/components/NativeFeedbackProvider'
import NativeMobileExperience from '@/components/NativeMobileExperience'
import NativeAmountKeypad from '@/components/NativeAmountKeypad'
import NativeShortcutHandler from '@/components/NativeShortcutHandler'
import NativeDownloadCenter from '@/components/NativeDownloadCenter'
import DirectorAlertListener from '@/components/DirectorAlertListener'
import PrivacyBlurShield from '@/components/PrivacyBlurShield'

const brandFont = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-brand',
  display: 'swap',
})
import ClientPowerSyncWrapper from '@/components/ClientPowerSyncWrapper'
import AppCacheGuard from '@/components/AppCacheGuard'
import AuthGuard from '@/components/AuthGuard'
import ProfileProvider, { ProfileRouteGuard } from '@/lib/ProfileContext'
import AppUpdateBanner from '@/components/AppUpdateBanner'
import PushActivityTracker from '@/components/PushActivityTracker'
import NetworkProvider from '@/lib/NetworkContext'
import OfflinePill from '@/components/OfflinePill'
import AppLaunchSplash from '@/components/AppLaunchSplash'

export const metadata = {
  title: 'Agence Pro',
  description: 'Gestion des opérations et des pèlerins',
  manifest: '/manifest.webmanifest',
  icons: {
    icon: '/icon-192x192.png',
    apple: '/icon-192x192.png',
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Agence Pro',
  },
}

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: 'cover',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="fr" suppressHydrationWarning className={`overscroll-y-contain ${brandFont.variable}`}>
      <head>
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <meta name="apple-mobile-web-app-title" content="Agence Pro" />
        <meta name="theme-color" content="#ffffff" data-ap-theme-color="true" />

        <style dangerouslySetInnerHTML={{
          __html: `
            /* 0. Masquage instantané frame-0 du splash si déjà joué durant cette session */
            html[data-ap-splash-done="1"] #ap-launch-splash {
              display: none !important;
            }

            /* 1. Verrouillage du scroll et des rebonds */
            html, body {
              overscroll-behavior-y: contain !important;
              -webkit-overflow-scrolling: touch;
              margin: 0 !important;
              padding: 0 !important;
              min-height: 100vh;
              min-height: -webkit-fill-available;
              touch-action: pan-x pan-y !important;
              -webkit-text-size-adjust: 100% !important;
              -moz-text-size-adjust: 100% !important;
              text-size-adjust: 100% !important;
            }

            /* 2. Empêcher la sélection accidentelle */
            body {
              -webkit-touch-callout: none;
              -webkit-user-select: none;
              user-select: none;
            }

            input, textarea {
              -webkit-user-select: text !important;
              user-select: text !important;
            }

            @media screen and (-webkit-min-device-pixel-ratio: 0) {
              select:focus,
              textarea:focus,
              input:focus {
                font-size: 16px !important;
              }
            }
          `
        }} />

        <script dangerouslySetInnerHTML={{
          __html: `try {
            if (sessionStorage.getItem('agencepro_launch_splash_done') === '1') {
              document.documentElement.setAttribute('data-ap-splash-done', '1');
            }
            var p = (window.location.pathname || '/').replace(/\\/+$/, '') || '/';
            var isMob = window.innerWidth < 768;
            var isAgence = p.indexOf('/agence') === 0;
            var agenceDark = false;
            var appDark = false;
            try { agenceDark = localStorage.getItem('compta_theme_dark') === 'true'; } catch (_) {}
            try { appDark = localStorage.getItem('app-theme') === 'dark'; } catch (_) {}
            if (appDark && !isAgence) {
              document.documentElement.classList.add('dark');
              document.documentElement.dataset.theme = 'dark';
            }
            var c = '#ffffff';
            if (isAgence) {
              if (p === '/agence' || p === '/agence/dashboard') c = isMob ? (agenceDark ? '#1c1c1e' : '#1e293b') : (agenceDark ? '#000000' : '#fbfbfb');
              else c = agenceDark ? '#161618' : (p === '/agence/compta' ? '#fafbfd' : '#ffffff');
            } else if (appDark) {
              if (isMob && (p === '/hajj' || p === '/hajj/dashboard' || p === '/hajj/dash' || p === '/hajj/repartition-hotels')) c = '#2563eb';
              else if (p === '/hajj/liste-pelerins' || p === '/hajj/ajouter-pelerin' || p === '/hajj/comptabilite' || p === '/hajj/virements' || p === '/hajj/documents' || p === '/hajj/etat-general' || p.indexOf('/hajj/pelerin') === 0 || p.indexOf('/hajj/modifier-pelerin') === 0) c = '#161920';
              else c = '#0e1014';
            } else {
              if (p === '/') c = '#f9fafb';
              else if (p === '/login') c = '#f4f6f8';
              else if (p === '/profile-selection') c = '#f8fafc';
              else if (isMob && (p === '/hajj' || p === '/hajj/dashboard' || p === '/hajj/dash' || p === '/hajj/repartition-hotels')) c = '#2563eb';
              else if (p === '/hajj/nusuk' || p.indexOf('/hajj/admin') === 0) c = '#f8fafc';
            }
            var isAndroidWeb = /Android/i.test(navigator.userAgent || '') && !window.Capacitor;
            var sysDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
            var isLightHex = c === '#ffffff' || c === '#f9fafb' || c === '#f4f6f8' || c === '#f8fafc' || c === '#fafbfd' || c === '#fbfbfb';
            if (isAndroidWeb && sysDark && !agenceDark && !appDark && isLightHex) c = '#0f172a';
            document.documentElement.style.setProperty('--status-bar-bg', c);
            document.documentElement.style.setProperty('background-color', c, 'important');
            var tm = document.querySelector('meta[name="theme-color"]');
            if (tm) tm.setAttribute('content', c);
          } catch (_) {}`
        }} />

        <script dangerouslySetInnerHTML={{
          __html: `try {
            document.addEventListener('gesturestart', function(e) { e.preventDefault(); }, { passive: false });
            document.addEventListener('gesturechange', function(e) { e.preventDefault(); }, { passive: false });
            document.addEventListener('gestureend', function(e) { e.preventDefault(); }, { passive: false });

            document.addEventListener('touchstart', function(e) {
              if (e.touches.length > 1) e.preventDefault();
            }, { passive: false });
          } catch (_) {}`
        }} />
      </head>
      
      <body className="min-h-screen m-0 p-0 antialiased text-slate-900 flex flex-col overscroll-y-contain bg-white dark:bg-[#0E1014]">
        <AppLaunchSplash />
        <NetworkProvider>
          <AppUpdateBanner />
          <AppCacheGuard />
          <ClientPowerSyncWrapper>
            <ProfileProvider>
              <AuthGuard>
                <ProfileRouteGuard>
                  <UIProvider>
                    <NativeBackButton />
                    <NativeFeedbackProvider />
                    <NativeMobileExperience />
                    <NativeAmountKeypad />
                    <NativeShortcutHandler />
                    <NativeDownloadCenter />
                    <DirectorAlertListener />
                    <PrivacyBlurShield />
                    <ThemeColorSync />

                    {/* Bandeau d'arrière-plan sans décalage de contenu */}
                    <TopBarContainer />

                    {/* Micro-pilule hors-ligne ultra-compacte dans le flux (zéro donnée masquée) */}
                    <OfflinePill />

                    <main className="flex-1 flex flex-col min-h-screen lg:pl-64">
                      {children}
                    </main>

                    <PwaInstaller />
                    <PushActivityTracker />
                  </UIProvider>
                </ProfileRouteGuard>
              </AuthGuard>
            </ProfileProvider>
          </ClientPowerSyncWrapper>
        </NetworkProvider>
      </body>
    </html>
  )
}