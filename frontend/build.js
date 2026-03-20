const fs = require('fs');
const path = require('path');

// When building on Vercel, it uses the environment variables set in the Vercel dashboard.
// For local development, it will fall back to hardcoded strings ONLY if no env vars are found.
const config = `
const FIREBASE_CONFIG = {
  apiKey: "${process.env.FIREBASE_API_KEY || 'AIzaSyDNyjdzomNXCbW60xHNszqi_RKjQFDlsJI'}",
  authDomain: "${process.env.FIREBASE_AUTH_DOMAIN || 'mockify-ai-b8f64.firebaseapp.com'}",
  projectId: "${process.env.FIREBASE_PROJECT_ID || 'mockify-ai-b8f64'}",
  storageBucket: "${process.env.FIREBASE_STORAGE_BUCKET || 'mockify-ai-b8f64.firebasestorage.app'}",
  messagingSenderId: "${process.env.FIREBASE_MESSAGING_SENDER_ID || '64697306756'}",
  appId: "${process.env.FIREBASE_APP_ID || '1:64697306756:web:b07eec3e1479137e107cd1'}",
  measurementId: "${process.env.FIREBASE_MEASUREMENT_ID || 'G-JHFZTF2XSJ'}"
};
`;

const dest = path.join(__dirname, 'js', 'firebase-config.js');
fs.writeFileSync(dest, config.trim());
console.log('✅ Generated js/firebase-config.js successfully!');
