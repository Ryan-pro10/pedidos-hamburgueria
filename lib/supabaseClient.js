import { createClient } from "@supabase/supabase-js";

// Cliente do Supabase usando só a chave pública (publishable/anon).
// A segurança de verdade fica nas políticas RLS do banco.
// Nunca use a service_role/secret key no navegador.
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export const supabaseConfigurado = Boolean(url && anonKey && !url.includes("SEU-PROJETO"));

export const supabase = supabaseConfigurado ? createClient(url, anonKey) : null;
