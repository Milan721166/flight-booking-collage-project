export function validateRuntimeConnections(values:{DATABASE_URL?:string;JWT_SECRET?:string}){
 const connection=values.DATABASE_URL?.trim();
 if(!connection)throw new Error('DATABASE_URL is required. Set it in Coolify Environment Variables or the local Docker Compose override.');
 let url:URL;
 try{url=new URL(connection);}catch{throw new Error('DATABASE_URL must be a valid MySQL connection URL.');}
 if(url.protocol!=='mysql:'||!url.hostname)throw new Error('DATABASE_URL must be a valid MySQL connection URL.');
 if(/YOUR_DB_HOST|YOUR_DB_USER|configure-user|mysql-host/i.test(url.hostname+' '+url.username))throw new Error('DATABASE_URL still contains example values. Configure the existing MySQL connection in Coolify Environment Variables.');
 const secret=values.JWT_SECRET??'';
 if(secret.length<32)throw new Error('JWT_SECRET must contain at least 32 characters. Set a private value in Coolify Environment Variables.');
 if(/^replace-with|^replace-this/i.test(secret))throw new Error('JWT_SECRET still contains an example value. Configure a private JWT_SECRET in Coolify Environment Variables.');
}
