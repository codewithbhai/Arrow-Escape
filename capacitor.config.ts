import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.codewithbhai.arrowescape',
  appName: 'Arrow Escape',
  webDir: 'dist',
  backgroundColor: '#ff9d1e',
  android: { allowMixedContent: false },
  ios: { contentInset: 'never', scrollEnabled: false },
  plugins: {
    SplashScreen: { launchAutoHide: false, backgroundColor: '#ff9d1e', showSpinner: false },
    StatusBar: { overlaysWebView: true, style: 'LIGHT' },
  },
};
export default config;
