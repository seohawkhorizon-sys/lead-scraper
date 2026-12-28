import {createClient} from '@supabase/supabase-js';
export const domains=['builtwithrocket.new','created.app'];
export function target(raw){const u=new URL(raw);if(u.protocol!=='https:'||u.username||u.password||u.port||!domains.some(d=>u.hostname.endsWith('.'+d)))throw Error('Only HTTPS platform subdomains allowed');return u}
export function db(){return createClient(process.env.SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false}})}
export const presets={'builtwithrocket.new':['"book now"','"free quote"','"call us"','barber OR salon OR spa','cleaning OR painting OR roofing','dentist OR clinic','restaurant OR catering'],'created.app':['"book now"','"free quote"','barber','painting OR cleaning OR detailing','"call us"']};
export const fail=e=>Response.json({error:e.message},{status:400});
