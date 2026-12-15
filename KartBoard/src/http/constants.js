const API_VERSION = 2;
// Hosted paths. Change the public location here and nowhere else.
const SITE_ORIGIN = 'https://designacle.au';
// Public section that holds KartBoard. Only KartBoard lives under it.
const HOSTED_SECTION_PATH = '/happykarts';
// Public board and controller (no Cloudflare Access).
const HOSTED_BASE_PATH = `${HOSTED_SECTION_PATH}/kartboard`;
// Old public prefix. The Worker answers it with a 301 to HOSTED_BASE_PATH.
const LEGACY_BASE_PATH = '/auth/apps/kartboard';
// Admin stays behind Cloudflare Access.
const ADMIN_BASE_PATH = '/auth/apps/kartboard-admin';
const PUBLIC_BOARD_URL = `${SITE_ORIGIN}${HOSTED_BASE_PATH}/board.html`;
const CONTROLLER_URL = `${SITE_ORIGIN}${HOSTED_BASE_PATH}/control.html`;
const HELP_URL = `${SITE_ORIGIN}${HOSTED_BASE_PATH}/help.html`;
const ADMIN_URL = `${SITE_ORIGIN}${ADMIN_BASE_PATH}/admin.html`;
const ACCESS_TEAM_DOMAIN = 'designacle.cloudflareaccess.com';
const CONTROLLER_HEADER = 'x-kartboard-request';
const CONTROLLER_HEADER_VALUE = '1';
const SESSION_COOKIE = 'kartboard_session';
const SESSION_TTL_MS = 180 * 24 * 60 * 60 * 1000;
const MAX_BODY_BYTES = 100_000;
const SECURITY_HEADERS = Object.freeze({
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy': "default-src 'self'; connect-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; base-uri 'none'; form-action 'self'",
  'X-Robots-Tag': 'noindex, nofollow'
});

module.exports = {
  API_VERSION, SITE_ORIGIN, HOSTED_SECTION_PATH, HOSTED_BASE_PATH, LEGACY_BASE_PATH, ADMIN_BASE_PATH,
  PUBLIC_BOARD_URL, CONTROLLER_URL, HELP_URL, ADMIN_URL, ACCESS_TEAM_DOMAIN,
  CONTROLLER_HEADER, CONTROLLER_HEADER_VALUE, SESSION_COOKIE, SESSION_TTL_MS, MAX_BODY_BYTES, SECURITY_HEADERS
};
