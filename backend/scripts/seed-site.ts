import '../src/config/env.js';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { db } from '../src/database/client.js';
import { siteSchema } from '../src/modules/admin/content.js';
if(!['localhost','127.0.0.1'].includes(new URL(process.env.DATABASE_URL!).hostname))throw new Error('Website initialization is restricted to local development.');
try{
 const data=siteSchema.parse(JSON.parse(await readFile(new URL('../src/modules/admin/site-defaults.json',import.meta.url),'utf8')));
 const destinations:Record<string,{city:string;description:string;image:string}>={DEL:{city:'New Delhi',description:'Old stories. New adventures.',image:'photo-1587474260584-136574528ed5'},BOM:{city:'Mumbai',description:'A city with a rhythm of its own.',image:'photo-1529253355930-ddbe423a2ac7'},DXB:{city:'Dubai',description:'A different kind of horizon.',image:'photo-1512453979798-5ea266f8880c'}};
 for(const a of await db.airport.findMany()){const d=destinations[a.iata];if(d)data.destinations.push({id:randomUUID(),airportId:a.id,city:d.city,description:d.description,imageUrl:`https://images.unsplash.com/${d.image}?w=850&auto=format&fit=crop`,enabled:true});}
 await db.systemSetting.upsert({where:{key:'booking-site'},update:{},create:{key:'booking-site',value:data}});
 console.log('Website content initialized without overwriting admin changes.');
}finally{await db.$disconnect();}
