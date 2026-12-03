import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.veyon.attendance',
  appName: 'attendance',
  webDir: 'dist/attendance/browser',
  server: {
    androidScheme: 'https',
    cleartext: true
  }
};

export default config;
