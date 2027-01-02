import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.codewithbhai.arrowescape',
  appName: 'Arrow Escape',
  webDir: 'dist',
  backgroundColor: '#ff9d1e',
  android: { allowMixedContent: false },
  ios: {
    contentInset: 'never',
    scrollEnabled: false,
    // The ad kit stops an iOS app at launch unless it has its own AdMob id, so iOS goes without ads until it has one.
    includePlugins: ['@capacitor/app', '@capacitor/haptics', '@capacitor/preferences', '@capacitor/share', '@capacitor/splash-screen', '@capacitor/status-bar'],
  },
  plugins: {
    SplashScreen: { launchAutoHide: false, backgroundColor: '#ff9d1e', showSpinner: false },
    StatusBar: { overlaysWebView: true, style: 'LIGHT' },
  },
};
export default config;
