import { z } from 'zod';
import { readFile } from 'node:fs/promises';
import { db } from '../../database/client.js';
import { AppError } from '../../core/errors.js';
const text=z.string().trim().min(1).max(2000);
export const imageUrl=z.string().max(2000).refine(v=>{try{return new URL(v).protocol==='https:';}catch{return false;}},'Use an HTTPS image URL.');
export const siteSchema=z.object({
 brand:z.object({name:text,accent:z.string().regex(/^#[0-9a-fA-F]{6}$/),tagline:text,copyright:text,notice:text,developerCredit:text.default('Developed by Milan Sahoo')}),
 hero:z.object({eyebrow:text,title:text,highlight:text,description:text,imageUrl,cardEyebrow:text,cardTitle:text,coordinates:text}),
 sections:z.object({destinations:z.boolean(),benefits:z.boolean(),banner:z.boolean()}),
 copy:z.record(z.string().max(200),z.string().max(3000)),
 destinations:z.array(z.object({id:z.uuid(),airportId:z.uuid(),city:text,description:text,imageUrl,enabled:z.boolean()})).max(100),
 benefits:z.array(z.object({id:z.uuid(),title:text,description:text,icon:z.enum(['search','seat','shield']),enabled:z.boolean()})).max(20),
 nationalities:z.array(z.object({id:z.uuid(),code:z.string().regex(/^[A-Z]{2}$/),name:text})).max(250),
}).strict();
export type SiteContent=z.infer<typeof siteSchema>;
export async function getSite(){
 const row=await db.systemSetting.findUnique({where:{key:'booking-site'}});
 // Empty databases can render the site and open the admin editor without seeding data.
 const value=row?row.value:JSON.parse(await readFile(new URL('./site-defaults.json',import.meta.url),'utf8'));
 return siteSchema.parse(value);
}
export async function validateSite(value:unknown){const site=siteSchema.parse(value);const ids=[...new Set(site.destinations.map(d=>d.airportId))];if(await db.airport.count({where:{id:{in:ids}}})!==ids.length)throw new AppError(422,'A destination references an airport that no longer exists.');for(const items of [site.destinations,site.benefits,site.nationalities]){if(new Set(items.map(i=>i.id)).size!==items.length)throw new AppError(422,'Each content item must have a unique ID.');}if(new Set(site.nationalities.map(n=>n.code)).size!==site.nationalities.length)throw new AppError(422,'Nationality codes must be unique.');return site;}
