import type { CapacitorConfig } from '@capacitor/cli';
import { KeyboardResize } from '@capacitor/keyboard';

const config: CapacitorConfig = {
  appId: 'com.agencepro.app',
  appName: 'Agence Pro',
  webDir: 'out',
  server: {
    androidScheme: 'https',
    cleartext: true,
    allowNavigation: [
      'gestion-pelerins.vercel.app',
      'api.ocr.space'
    ]
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 0,
      launchAutoHide: true,
      backgroundColor: '#FFFFFFFF',
      showSpinner: false,
    },
    StatusBar: {
      // Épouse le haut de l'écran sans créer d'espace blanc artificiel
      overlaysWebView: true,
    },
    Keyboard: {
      resize: KeyboardResize.Body,
      resizeOnFullScreen: true,
    },
    PushNotifications: {
      presentationOptions: ['badge', 'sound', 'alert'],
    },
    NavigationBar: {
      // Empêche le bas de l'application de passer sous les boutons virtuels Android
      overlay: false,
    }
  }
};

export default config;
