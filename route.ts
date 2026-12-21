import { env } from 'cloudflare:workers'
import { getChatGPTUser } from '../../chatgpt-auth'
import { api } from '../../../server/api.mjs'
export const dynamic = 'force-dynamic'
async function handle(req: Request) {
  const u = await getChatGPTUser()
  return api(req, env, u ? { id: u.userId, name: u.displayName, email: u.email } : null)
}
export { handle as GET, handle as POST, handle as PUT, handle as DELETE }
