/**
 * CSP strict (PRD §5) — menutup TODO(sprint-10) di next.config.mjs.
 *
 * Pola resmi Next.js App Router: middleware menyisipkan nonce segar per
 * request, mengirim header `Content-Security-Policy` kembali KE server
 * (request headers) sehingga Next menempelkan nonce yang sama ke script
 * inline bootstrap-nya, dan mengirim header yang sama ke browser
 * (response headers). `'strict-dynamic'` lalu me-legitimasi script yang
 * diinject oleh script ber-nonce — tanpa source allowlist yang mudah
 * dielakkan di script-src.
 *
 * Saat dev, `'unsafe-eval'` dibolehkan karena React refresh memakai
 * eval — hanya aktif NODE_ENV=development, tidak pernah ikut di build
 * produksi.
 *
 * Sumber eksternal yang diketahui (semua dicatat di globals.css / server/media.ts):
 *  - style : fonts.googleapis.com (Material Symbols) + style attr React
 *            (bar progres ber-`style={{width}}` — nonce tak memungkinkan)
 *  - font  : fonts.gstatic.com
 *  - img/media : MinIO `http://localhost:9000/cbt-media/*` (URL absolut
 *            tersimpan di DB — lihat putMedia)
 */
import { NextRequest, NextResponse } from 'next/server'

export function middleware(request: NextRequest) {
  const nonce = btoa(crypto.randomUUID())
  const dev = process.env.NODE_ENV !== 'production'

  const scriptSrc = dev
    ? `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' 'unsafe-eval'`
    : `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'`

  const csp = [
    `default-src 'self'`,
    scriptSrc,
    `style-src 'self' 'unsafe-inline' https://fonts.googleapis.com`,
    `font-src 'self' https://fonts.gstatic.com`,
    `img-src 'self' data: blob: http://localhost:9000`,
    `media-src 'self' blob: http://localhost:9000`,
    `connect-src 'self' http://localhost:9000`,
    `object-src 'none'`,
    `base-uri 'self'`,
    `frame-ancestors 'none'`,
    `form-action 'self'`,
  ].join('; ')

  const requestHeaders = new Headers(request.headers)
  requestHeaders.set('x-nonce', nonce)
  requestHeaders.set('Content-Security-Policy', csp)

  const response = NextResponse.next({ request: { headers: requestHeaders } })
  response.headers.set('Content-Security-Policy', csp)
  return response
}

export const config = {
  // Statik Next tidak butuh nonce (tidak mengeksekusi HTML): matcher
  // melewatinya agar tidak ikut jadi dynamic.
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
}
