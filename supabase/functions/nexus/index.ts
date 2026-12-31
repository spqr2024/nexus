import postgres from 'postgres'
import {api,telegram101} from './api.mjs'

// Use only the dedicated Nexus credentials. The platform URL may supply
// connection metadata; its privileged password and username are never used.
function connectionUrl() {
  const explicit = Deno.env.get('NEXUS_DB_URL')
  if (explicit) return explicit
  const password = Deno.env.get('NEXUS_DB_PASSWORD')
  const platformUrl = Deno.env.get('SUPABASE_DB_URL')
  const projectUrl = Deno.env.get('SUPABASE_URL')
  if (!password || !/^[a-f0-9]{64}$/.test(password) || !platformUrl || !projectUrl) return
  const project = new URL(projectUrl).hostname.match(/^([a-z0-9]{20})\.supabase\.co$/)?.[1]
  if (!project) return
  const platform = new URL(platformUrl)
  const host = platform.hostname
  const shared = /^[a-z0-9-]+\.pooler\.supabase\.com$/.test(host)
  if (!shared && host !== `db.${project}.supabase.co`) return
  // Reconstruct, rather than edit, so no privileged credential or URL parameter survives.
  const username = shared ? `nexus_runtime.${project}` : 'nexus_runtime'
  return `postgresql://${username}:${password}@${host}:${shared ? 6543 : 5432}/postgres`
}

let db
try {
  const url = connectionUrl()
  if (url) {
    const parsed = new URL(url)
    if (/^nexus_runtime(?:\.[a-z0-9]{20})?$/.test(decodeURIComponent(parsed.username)) &&
        ['postgresql:', 'postgres:'].includes(parsed.protocol)) {
      db = postgres(url, { prepare: false, max: 1, ssl: true, idle_timeout: 5, connect_timeout: 8 })
    }
  }
} catch { /* Never log credentials or connection URLs. */ }

// Serialize DB statements to avoid pipelining through the transaction pooler.
// The two source fetches can still run concurrently.
let pending = Promise.resolve()
function query(s, v = []) {
  const next = pending.then(async () => {
    if (!db) throw new Error('database_unconfigured')
    const [identity] = await db`select current_user as role`
    if (identity?.role !== 'nexus_runtime') throw new Error('database_role_mismatch')
    return await db.unsafe(s, v)
  })
  pending = next.then(() => undefined, () => undefined)
  return next
}

const secrets=Object.fromEntries(['CF_TOKEN','CF_ACCOUNT','BOT_TOKEN','CRON_KEY','DESKTOP_KEY','WEBHOOK_SECRET','STARTUP_KEY']
 .map(k=>[k,Deno.env.get('NEXUS_'+k)]))
Deno.serve(async(req)=>{
  try {
    return await (new URL(req.url).pathname.endsWith('/telegram')?telegram101:api)(req,query,secrets)
  } catch {
    return Response.json({error:'operation_failed'},{status:503,headers:{'Cache-Control':'no-store'}})
  }
})

