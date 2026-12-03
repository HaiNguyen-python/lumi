/** App-wide settings: the name, version and the HaiEduTech backend (shared with Adaptive Programming Lab). */
export const APP = {
  name: 'Lumi',
  version: '1.1.0',
  mascot: 'Norppa',
  /** The public address (GitHub Pages with a custom domain, see docs/DOMAIN.md). */
  url: 'https://lumi.haiedutech.com/',
};

/**
 * The database: HaiEduTech's Lovable Cloud (Supabase) project, the same one Adaptive Programming Lab uses.
 * Accounts are HaiEduTech accounts; this app's tables and functions all start with `finnlab_`
 * (supabase/migrations/20261202160000_finnlab.sql). The key is the public (anon) key: on its own it can read nothing;
 * a signed-in learner can only read and change their own rows (row-level security).
 */
export const DB = {
  url: 'https://ldbrjxtqcnrbdimexrif.supabase.co',
  key: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxkYnJqeHRxY25yYmRpbWV4cmlmIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQxMDY1MjcsImV4cCI6MjA4OTY4MjUyN30.kdxoULo81AFuXO7d0CcWp_83hmDMmJXlAchOIKSeddI',
};

/** Norppa, the AI tutor: the Edge Function in supabase/functions/finnlab-tutor (the Claude API key stays on the server). */
export const TUTOR_URL = `${DB.url}/functions/v1/finnlab-tutor`;
