import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.justarya4it.scorpiodailyexpensetracker',
  appName: 'Scorpio Daily Expense Tracker',
  webDir: 'dist',
  server: {
    androidScheme: 'https'
  },
  plugins: {
    SocialLogin: {
      providers: {
        google: true
      }
    }
  }
};

export default config;
