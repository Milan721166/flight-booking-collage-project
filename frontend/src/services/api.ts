let token='';
let refreshPromise:Promise<boolean>|null=null;
export function setToken(value:string) {token=value;}
export function getToken() {return token;}
async function renew() {
  if(!refreshPromise) refreshPromise=fetch('/api/v1/auth/refresh',{method:'POST',credentials:'include'}).then(async response=>{if(!response.ok)return false;setToken((await response.json()).data.accessToken);return true;}).catch(()=>false).finally(()=>{refreshPromise=null;});
  return refreshPromise;
}
export async function api<T>(path:string,options:RequestInit={},retry=true):Promise<T> {
  const response=await fetch(`/api/v1${path}`,{...options,credentials:'include',headers:{'Content-Type':'application/json',...(token?{Authorization:`Bearer ${token}`} : {}),...options.headers}});
  if(response.status===401&&retry&&!path.startsWith('/auth/')) {if(await renew())return api<T>(path,options,false);window.dispatchEvent(new Event('session-expired'));}
  const payload=await response.json();
  if(!response.ok) throw new Error(payload.error?.message ?? 'Unable to connect to AEROCORE.');
  return payload.data;
}
