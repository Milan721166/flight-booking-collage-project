import { config } from 'dotenv';
import { validateRuntimeConnections } from './validate-runtime.js';
config();
// Docker injects configuration directly; local development can use ignored overrides.
if (!['production','test'].includes(process.env.NODE_ENV ?? '')) config({path:'.env.local',override:true});
export const env = {
  port: Number(process.env.PORT ?? 4000),
  host: process.env.HOST ?? '127.0.0.1',
  proxyHops: Number(process.env.TRUST_PROXY_HOPS ?? 0),
  cookieSecure: process.env.COOKIE_SECURE === undefined ? process.env.NODE_ENV === 'production' : process.env.COOKIE_SECURE === 'true',
  origin: process.env.APP_ORIGIN ?? 'http://127.0.0.1:5173',
  secret: process.env.JWT_SECRET ?? '',
  demo: process.env.ENABLE_DEMO_LOGIN === 'true' && process.env.NODE_ENV !== 'production',
};
validateRuntimeConnections({DATABASE_URL:process.env.DATABASE_URL,JWT_SECRET:process.env.JWT_SECRET});
