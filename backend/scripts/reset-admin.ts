import '../src/config/env.js';
import { Prisma } from '@prisma/client';
import { hash } from 'bcryptjs';
import { db } from '../src/database/client.js';

async function main(){
  if(!process.argv.includes('--confirm-delete-all-data'))throw new Error('This deletes all application data. Pass --confirm-delete-all-data explicitly.');
  const target=new URL(process.env.DATABASE_URL!);
  console.log(`Resetting application data on ${target.hostname}:${target.port}${target.pathname}; preserving schema and migration history.`);
  const models=Prisma.dmmf.datamodel.models;
  const tables=models.map(m=>m.dbName??m.name);
  const existing=await db.$queryRaw<{TABLE_NAME:string;ENGINE:string}[]>`SELECT TABLE_NAME, ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE()`;
  if(existing.some(t=>t.TABLE_NAME!=='_prisma_migrations'&&(!tables.includes(t.TABLE_NAME)||t.ENGINE!=='InnoDB')))throw new Error('Unexpected tables or nontransactional storage found; reset stopped.');
  const admin=await db.user.findUnique({where:{email:'admin@aerocore.local'}});
  const password=process.env.DEMO_PASSWORD;
  if(!admin&&(!password||password.length<12))throw new Error('Set DEMO_PASSWORD to at least 12 characters.');
  const passwordHash=admin?.passwordHash??await hash(password!,12);
  await db.$transaction(async tx=>{
    // These checks are connection-local; all deletes and the new identity commit together.
    await tx.$executeRawUnsafe('SET FOREIGN_KEY_CHECKS = 0');
    try{
      for(const table of tables){
        if(!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(table))throw new Error('Invalid schema table name.');
        await tx.$executeRawUnsafe(`DELETE FROM \`${table}\``);
      }
      const user=await tx.user.create({data:{email:'admin@aerocore.local',displayName:'Administrator',passwordHash}});
      const role=await tx.role.create({data:{name:'Super Administrator'}});
      const permission=await tx.permission.create({data:{key:'*',description:'Full administrator access'}});
      await tx.userRole.create({data:{userId:user.id,roleId:role.id}});
      await tx.rolePermission.create({data:{roleId:role.id,permissionId:permission.id}});
    }finally{
      await tx.$executeRawUnsafe('SET FOREIGN_KEY_CHECKS = 1');
    }
  },{timeout:60000});
  const remaining:Record<string,number>={};
  for(const table of tables){
    const rows=await db.$queryRawUnsafe<{total:bigint}[]>(`SELECT COUNT(*) AS total FROM \`${table}\``);
    if(Number(rows[0].total))remaining[table]=Number(rows[0].total);
  }
  console.log('Remaining application rows:',JSON.stringify(remaining));
  const expected=['users','roles','permissions','user_roles','role_permissions'];
  if(Object.keys(remaining).length!==expected.length||expected.some(t=>remaining[t]!==1))throw new Error('Unexpected remaining data after reset.');
  console.log('Verified: one admin with full permissions; all other application tables empty. Existing admin password preserved.');
}
main().catch(error=>{console.error(error instanceof Error?error.message:'Reset failed');process.exitCode=1;}).finally(()=>db.$disconnect());
