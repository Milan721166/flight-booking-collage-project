import { adminRoutes } from './modules/admin/routes.js';
import { db } from './database/client.js';
import { getSite } from './modules/admin/content.js';
import express, { type NextFunction, type Request, type Response } from 'express';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { env } from './config/env.js';
import { AppError } from './core/errors.js';
import { authService, hasPermission, type Identity } from './modules/auth/service.js';
import { operationsService } from './modules/operations/service.js';
import { schedulingService } from './modules/scheduling/service.js';
import { publicBookingRoutes } from './modules/bookings/public-routes.js';

declare global { namespace Express { interface Request { identity?:Identity } } }
const loginSchema = z.object({email:z.email().max(254),password:z.string().min(1).max(200)});
const scheduleSchema = z.object({flightId:z.uuid(),aircraftId:z.uuid(),gateId:z.uuid(),runwayId:z.uuid(),departure:z.iso.datetime(),arrival:z.iso.datetime()}).refine(v=>new Date(v.arrival)>new Date(v.departure),{message:'Arrival must be after departure.'});
const statusSchema = z.object({status:z.enum(['SCHEDULED','BOARDING','DEPARTED','ARRIVED','DELAYED','CANCELLED']),version:z.number().int().nonnegative(),reason:z.string().trim().min(3).max(300)});
const refreshCookie = (req:Request)=>req.headers.cookie?.split(';').map(s=>s.trim()).find(s=>s.startsWith('aerocore_refresh='))?.slice('aerocore_refresh='.length) ?? '';
const secureCookie = {httpOnly:true,secure:env.cookieSecure,sameSite:'strict' as const,path:'/api/v1/auth',maxAge:7*86400000};
async function requireIdentity(req:Request,_res:Response,next:NextFunction) {
  try { const token = req.headers.authorization?.replace(/^Bearer /,''); if(!token) throw new AppError(401,'Please sign in to continue.'); req.identity = await authService.verify(token); next(); } catch(e) { next(e); }
}
function permit(permission:string) { return (req:Request,_res:Response,next:NextFunction)=>{if(!req.identity||!hasPermission(req.identity,permission)) return next(new AppError(403,'You do not have permission for this action.'));next();}; }
export function createApp(onChange:()=>void = ()=>{}) {
  const app = express();
  if(env.proxyHops>0)app.set('trust proxy',env.proxyHops);
  app.use(helmet());
  app.use(express.json({limit:'32kb'}));
  app.use('/api',rateLimit({windowMs:60000,limit:240,standardHeaders:'draft-8',legacyHeaders:false}));
  app.use((req,_res,next)=>{
    const origin = req.headers.origin;
    if(origin && ![env.origin,'http://localhost:5173'].includes(origin)) return next(new AppError(403,'Origin is not allowed.'));
    next();
  });
  app.get('/api/v1/health',(_req,res)=>res.json({data:{status:'ok',simulation:true,demoLogin:env.demo}}));
  const loginLimit = rateLimit({windowMs:15*60000,limit:20,standardHeaders:'draft-8',legacyHeaders:false});
  const session = (res:Response,result:Awaited<ReturnType<typeof authService.demo>>)=>{res.cookie('aerocore_refresh',result.refresh,secureCookie);res.json({data:{user:result.user,accessToken:result.accessToken}});};
  app.post('/api/v1/auth/login',loginLimit,async(req,res)=>{const body=loginSchema.parse(req.body);session(res,await authService.login(body.email,body.password));});
  app.post('/api/v1/auth/demo',loginLimit,async(_req,res)=>session(res,await authService.demo()));
  app.post('/api/v1/auth/refresh',loginLimit,async(req,res)=>session(res,await authService.refresh(refreshCookie(req))));
  app.post('/api/v1/auth/logout',async(req,res)=>{await authService.logout(refreshCookie(req));res.clearCookie('aerocore_refresh',{path:'/api/v1/auth'});res.json({data:{success:true}});});
  app.get('/api/v1/board',async(_req,res)=>{const rows = await operationsService.flights('','',1,500);res.json({data:rows.items.map(({id,number,airline,origin,destination,departure,arrival,status,gate,terminal,estimatedDeparture})=>({id,number,airline,origin,destination,departure,arrival,status,gate,terminal,estimatedDeparture}))});});
  app.get('/api/v1/public/site',async(_req,res)=>res.json({data:{...await getSite(),airports:await db.airport.findMany({select:{id:true,iata:true,name:true,country:true}})}}));
  app.use('/api/v1/public',publicBookingRoutes(onChange));
  app.use('/api/v1',requireIdentity);
  app.use('/api/v1/admin',adminRoutes(onChange));
  app.get('/api/v1/auth/me',(req,res)=>res.json({data:req.identity}));
  app.get('/api/v1/operations',permit('operations.read'),async(_req,res)=>res.json({data:await operationsService.snapshot()}));
  app.get('/api/v1/flights',permit('operations.read'),async(req,res)=>{
    const filters=z.object({search:z.string().max(100).default(''),status:z.enum(['','SCHEDULED','BOARDING','DEPARTED','ARRIVED','DELAYED','CANCELLED']).default(''),page:z.coerce.number().int().min(1).default(1),pageSize:z.coerce.number().int().min(1).max(100).default(10)}).parse(req.query);
    res.json({data:await operationsService.flights(filters.search,filters.status,filters.page,filters.pageSize)});
  });
  app.get('/api/v1/scheduling/catalog',permit('scheduling.manage'),async(_req,res)=>res.json({data:await operationsService.catalog()}));
  app.post('/api/v1/scheduling',permit('scheduling.manage'),async(req,res)=>{const result=await schedulingService.create(scheduleSchema.parse(req.body),req.identity!.id);onChange();res.status(201).json({data:result});});
  app.patch('/api/v1/flights/:id/status',permit('flights.manage'),async(req,res)=>{const id=z.uuid().parse(req.params.id);const data=statusSchema.parse(req.body);const result=await schedulingService.status(id,data.status,data.version,data.reason,req.identity!.id);onChange();res.json({data:result});});
  app.use((_req,_res,next)=>next(new AppError(404,'Endpoint not found.')));
  app.use((error:unknown,_req:Request,res:Response,_next:NextFunction)=>{
    if(error instanceof z.ZodError) return res.status(422).json({error:{code:'VALIDATION_ERROR',message:error.issues.map(i=>i.message).join(' '),details:error.issues}});
    if(error instanceof AppError) return res.status(error.status).json({error:{code:'REQUEST_ERROR',message:error.message,details:error.details}});
    if(error instanceof Prisma.PrismaClientKnownRequestError && error.code==='P2002') return res.status(409).json({error:{code:'DUPLICATE',message:'This record already exists.'}});
    if(error instanceof Prisma.PrismaClientKnownRequestError && error.code==='P2003') return res.status(409).json({error:{code:'IN_USE',message:'This record is linked to other records. Remove those links before deleting or changing it.'}});
    if(error instanceof Prisma.PrismaClientKnownRequestError && error.code==='P2025') return res.status(404).json({error:{code:'NOT_FOUND',message:'Record not found.'}});
    console.error(JSON.stringify({level:'error',message:error instanceof Error?error.name:'UnknownError'}));
    return res.status(500).json({error:{code:'INTERNAL_ERROR',message:'Unable to complete the request. Please try again.'}});
  });
  return app;
}
