export default function handler(req, res) {
  res.status(200).json({
    ok: true,
    node: process.version,
    BALE_BOT_TOKEN: !!process.env.BALE_BOT_TOKEN,
    SUPABASE_URL: !!process.env.SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY: !!process.env.SUPABASE_SERVICE_ROLE_KEY,
    SUPABASE_SERVICE_KEY: !!process.env.SUPABASE_SERVICE_KEY,
    keys: Object.keys(process.env).filter(k => /SUPABASE|BALE/.test(k))
  });
}
