import { useEffect,useRef,type ReactNode } from 'react';
import { X,AlertCircle,ArrowUpRight,LoaderCircle } from 'lucide-react';
import { motion } from 'framer-motion';
import type { Status } from '../types';
export const labels:Record<Status,string>={SCHEDULED:'Scheduled',BOARDING:'Boarding',DEPARTED:'Departed',ARRIVED:'Arrived',DELAYED:'Delayed',CANCELLED:'Cancelled'};
export function Badge({status}:{status:string}) {return <span className={`badge ${status.toLowerCase()}`}><i/>{labels[status as Status]??status.replaceAll('_',' ').toLowerCase()}</span>;}
export function Loading() {return <div className="skeleton-grid" aria-label="Loading operations"><div className="skeleton wide"/>{[1,2,3,4,5,6].map(n=><div className="skeleton" key={n}/>)}</div>;}
export function ErrorState({error,retry}:{error:Error;retry:()=>void}) {return <div className="error-state"><AlertCircle size={32}/><h2>Unable to load operations</h2><p>{error.message}</p><button className="primary" onClick={retry}>Try again</button></div>;}
export function Empty({children}:{children:ReactNode}) {return <div className="empty"><span>—</span><p>{children}</p></div>;}
export function Modal({title,subtitle,children,onClose}:{title:string;subtitle?:string;children:ReactNode;onClose:()=>void}) {
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{const el=ref.current;el?.showModal();return()=>el?.close();},[]);
  return <dialog ref={ref} className="modal" onCancel={onClose} onClick={e=>{if(e.target===e.currentTarget)onClose();}}><div className="modal-heading"><div><span className="eyebrow">OPERATIONS WORKSPACE</span><h2>{title}</h2>{subtitle&&<p>{subtitle}</p>}</div><button className="icon-button" aria-label="Close dialog" onClick={onClose}><X size={20}/></button></div>{children}</dialog>;
}
export function Panel({title,subtitle,action,children,className=''}:{title:string;subtitle?:string;action?:ReactNode;children:ReactNode;className?:string}) {return <motion.section initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} className={`panel ${className}`}><div className="panel-heading"><div><h2>{title}</h2>{subtitle&&<p>{subtitle}</p>}</div>{action}</div>{children}</motion.section>;}
export function Busy({children,busy}:{children:ReactNode;busy:boolean}) {return <>{busy?<LoaderCircle className="spin" size={16}/>:null}{children}</>;}
export const ExternalArrow=()=> <ArrowUpRight size={16}/>;
export const time=(date:string)=>new Date(date).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit',timeZone:'UTC'});
export const dateLabel=(date:string)=>new Date(date).toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric',timeZone:'UTC'});
