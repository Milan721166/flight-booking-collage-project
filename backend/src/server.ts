import { createServer } from 'node:http';
import { Server } from 'socket.io';
import { env } from './config/env.js';
import { db } from './database/client.js';
import { createApp } from './app.js';
import { authService, hasPermission } from './modules/auth/service.js';
const server = createServer(createApp(()=>io.to('operations').emit('operations:changed')));
const io = new Server(server,{cors:{origin:[env.origin,'http://localhost:5173'],credentials:true}});
io.use(async(socket,next)=>{try {const user=await authService.verify(String(socket.handshake.auth.token ?? ''));if(!hasPermission(user,'operations.read')) throw new Error('Forbidden');socket.data.user=user;next();}catch{next(new Error('Unauthorized'));}});
io.on('connection',socket=>{socket.join('operations');setTimeout(()=>socket.disconnect(true),15*60000).unref();});
await db.$connect();
server.listen(env.port,env.host,()=>console.log(`AEROCORE API http://${env.host}:${env.port} — academic simulation`));
async function stop() {io.close();server.close();await db.$disconnect();process.exit(0);}
process.on('SIGINT',stop);process.on('SIGTERM',stop);
