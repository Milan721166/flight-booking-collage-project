import { createHash, randomBytes } from 'node:crypto';
import { compare } from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { db } from '../../database/client.js';
import { env } from '../../config/env.js';
import { AppError } from '../../core/errors.js';
const digest = (value:string)=>createHash('sha256').update(value).digest('hex');
export async function userContext(id:string) {
  const user = await db.user.findUnique({where:{id},include:{userRole_user:{include:{role:{include:{rolePermission_role:{include:{permission:true}}}}}}}});
  if(!user || user.deletedAt) throw new AppError(401,'Session is no longer valid.');
  return {id:user.id,email:user.email,name:user.displayName,roles:user.userRole_user.map(r=>r.role.name),permissions:[...new Set(user.userRole_user.flatMap(r=>r.role.rolePermission_role.map(p=>p.permission.key)))]};
}
export type Identity = Awaited<ReturnType<typeof userContext>>;
export function hasPermission(user:Identity,permission:string) { return user.permissions.includes('*') || user.permissions.includes(permission); }
async function issue(id:string) {
  const user = await userContext(id);
  const refresh = randomBytes(48).toString('hex');
  await db.refreshToken.create({data:{userId:id,tokenHash:digest(refresh),expiresAt:new Date(Date.now()+7*86400000)}});
  return {user,refresh,accessToken:jwt.sign({sub:id},env.secret,{expiresIn:'15m',issuer:'aerocore',audience:'aerocore-web'})};
}
export const authService = {
  async login(email:string,password:string) {
    const user = await db.user.findUnique({where:{email}});
    if(!user || user.deletedAt || !await compare(password,user.passwordHash)) throw new AppError(401,'Email or password is incorrect.');
    return issue(user.id);
  },
  async demo() {
    if(!env.demo) throw new AppError(404,'Demo access is disabled.');
    return issue((await db.user.findUniqueOrThrow({where:{email:'admin@aerocore.local'}})).id);
  },
  async refresh(token:string) {
    const record = await db.refreshToken.findUnique({where:{tokenHash:digest(token)}});
    if(!record || record.revokedAt || record.expiresAt < new Date()) throw new AppError(401,'Please sign in again.');
    const changed = await db.refreshToken.updateMany({where:{id:record.id,revokedAt:null},data:{revokedAt:new Date()}});
    if(changed.count !== 1) throw new AppError(401,'Session was already refreshed.');
    return issue(record.userId);
  },
  async logout(token:string) { await db.refreshToken.updateMany({where:{tokenHash:digest(token)},data:{revokedAt:new Date()}}); },
  async verify(token:string) {
    try { const payload = jwt.verify(token,env.secret,{issuer:'aerocore',audience:'aerocore-web'}); if(typeof payload === 'string' || !payload.sub) throw new Error(); return await userContext(payload.sub); }
    catch { throw new AppError(401,'Please sign in to continue.'); }
  }
};
