import { createClient } from '@supabase/supabase-js'

export const SUPABASE_URL = 'https://jnlhzrzefwuxbqkcisck.supabase.co'
export const SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImpubGh6cnplZnd1eGJxa2Npc2NrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTQzNTI0MDIsImV4cCI6MjEwOTkyODQwMn0.7yC5kwyItV0nErpuD5J1u0QviOXRkFoZOvV7Lw9h8oI'

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
    storageKey: 'apollon-auth',
  },
})
