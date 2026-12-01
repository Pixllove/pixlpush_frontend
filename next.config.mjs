/** @type {import('next').NextConfig} */
const configuredBackendApiUrl = process.env.BACKEND_API_URL?.trim();
const sdkApiBaseUrl = configuredBackendApiUrl?.replace(/\/api\/v1\/?$/, '').replace(/\/$/, '');
const isLocalBackend = (() => {
  if (!sdkApiBaseUrl) return false;
  try {
    const { hostname } = new URL(sdkApiBaseUrl);
    return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1';
  } catch {
    return false;
  }
})();

const nextConfig = {
  reactStrictMode: true,
  // The published SDK defaults to the hosted PixlPush API. Bind it to the same
  // backend as the dashboard so development keys are validated by the backend
  // that issued them. A same-origin rewrite keeps local HTTP backends usable
  // from this app's HTTPS development server.
  webpack(config, { webpack }) {
    if (sdkApiBaseUrl) {
      config.plugins.push(new webpack.DefinePlugin({
        __PIXLPUSH_LOCAL_API__: isLocalBackend
          ? '(typeof window !== "undefined" ? window.location.origin : "http://localhost:3000") + "/__pixlpush-sdk"'
          : JSON.stringify(sdkApiBaseUrl),
      }));
    }
    return config;
  },
  // Serves Firebase's auth handler from our own origin so signInWithRedirect
  // works in browsers that block third-party storage (Chrome, Safari, Firefox).
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          // SAMEORIGIN, not DENY: Firebase's sign-in helper is framed from /__/ on this origin.
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
          // Production only: on a dev machine it would pin every localhost port to https.
          ...(process.env.NODE_ENV === 'production'
            ? [{ key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' }]
            : []),
        ],
      },
    ];
  },
  // The backend's default Stripe return address; the billing page lives one level up. The query string
  // (?checkout=success) is carried over.
  async redirects() {
    return [{ source: '/dashboard/settings/billing', destination: '/dashboard/billing', permanent: false }];
  },
  async rewrites() {
    return [
      ...(isLocalBackend && sdkApiBaseUrl
        ? [{ source: '/__pixlpush-sdk/:path*', destination: `${sdkApiBaseUrl}/:path*` }]
        : []),
      {
        source: '/__/:path*',
        destination: `https://${process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN}/__/:path*`,
      },
    ];
  },
};
export default nextConfig;
