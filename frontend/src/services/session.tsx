import { createContext,useContext,useEffect,useState,type ReactNode } from 'react';
import { api,setToken } from './api';
import type { User } from '../types';
type Session={user:User|null;loading:boolean;login:(email:string,password:string)=>Promise<void>;demo:()=>Promise<void>;logout:()=>Promise<void>};
const Context=createContext<Session>(null!);
export function SessionProvider({children}:{children:ReactNode}) {
  const [user,setUser]=useState<User|null>(null);const [loading,setLoading]=useState(true);
  const accept=(result:{user:User;accessToken:string})=>{setToken(result.accessToken);setUser(result.user);};
  useEffect(()=>{api<{user:User;accessToken:string}>('/auth/refresh',{method:'POST'}).then(accept).catch(()=>{}).finally(()=>setLoading(false));const expired=()=>{setToken('');setUser(null);};window.addEventListener('session-expired',expired);return()=>window.removeEventListener('session-expired',expired);},[]);
  return <Context.Provider value={{user,loading,login:async(email,password)=>accept(await api('/auth/login',{method:'POST',body:JSON.stringify({email,password})})),demo:async()=>accept(await api('/auth/demo',{method:'POST'})),logout:async()=>{await api('/auth/logout',{method:'POST'});setToken('');setUser(null);}}}>{children}</Context.Provider>;
}
export const useSession=()=>useContext(Context);
