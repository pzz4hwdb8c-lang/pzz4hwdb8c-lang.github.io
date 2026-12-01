// Vor den Modulen geladen. Nach dem Anlegen des Supabase-Projekts eintragen.
// Niemals den service_role-Schlüssel hier ablegen. Der anon-Schlüssel ist öffentlich,
// der Schutz liegt in den RLS-Policies.
window.PROVISIONSDESK_CONFIG = {
  SUPABASE_URL: "https://YOUR_PROJECT.supabase.co",
  SUPABASE_ANON_KEY: "YOUR_ANON_KEY",
};
