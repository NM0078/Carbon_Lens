// ฝั่งเซิร์ฟเวอร์เท่านั้น ค่าเริ่มต้นฟังเฉพาะเครื่องที่รันโปรแกรม
export function settings(env) {
  const port = Number(env.PORT || 8787)
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('PORT must be 1–65535')
  const site = env.PUBLIC_ORIGIN?.trim()
  if (!site) return { host: '127.0.0.1', port, origin: new URL('http://127.0.0.1:' + port).origin }
  const url = new URL(site)
  if (url.protocol !== 'https:' || (site !== url.origin && site !== url.origin + '/'))
    throw Error('PUBLIC_ORIGIN must be an HTTPS origin, for example https://carbon.example.org')
  if (!env.MAIL_FROM?.trim() || !env.RESEND_API_KEY?.trim())
    throw Error('Set MAIL_FROM and RESEND_API_KEY before enabling public access.')
  return { host: env.CONTAINER_BIND === '1' ? '0.0.0.0' : '127.0.0.1', port, origin: url.origin }
}
