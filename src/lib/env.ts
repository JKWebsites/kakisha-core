/**
 * Which environment this build talks to. Set VITE_APP_ENV on the host (Netlify) per deploy
 * context; locally `npm run dev` counts as "develop" and a production build as "production".
 */
export const APP_ENV: string =
  (import.meta.env.VITE_APP_ENV as string | undefined) ??
  (import.meta.env.DEV ? 'develop' : 'production')

export const isProduction = APP_ENV === 'production'
