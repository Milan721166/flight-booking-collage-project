import { useEffect,useRef } from 'react';
import L from 'leaflet';
import type { Airport,Flight } from '../types';
import 'leaflet/dist/leaflet.css';
export function OperationsMap({airports,flights}:{airports:Airport[];flights:Flight[]}) {
  const ref=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    if(!ref.current)return;
    const map=L.map(ref.current,{zoomControl:false,scrollWheelZoom:false,attributionControl:true}).setView([24,68],4);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',maxZoom:18}).addTo(map);
    L.control.zoom({position:'bottomright'}).addTo(map);
    const coords=(code:string)=>airports.find(a=>a.iata===code);
    for(const airport of airports) {
      const marker=L.circleMarker([+airport.latitude,+airport.longitude],{radius:6,color:'#fff',weight:3,fillColor:'#168aad',fillOpacity:1}).addTo(map);
      const content=document.createElement('div');content.textContent=`${airport.iata} · ${airport.name}`;marker.bindPopup(content);marker.bindTooltip(airport.iata,{permanent:true,direction:'top',className:'airport-label'});
    }
    const routes=new Set<string>();
    for(const flight of flights) {
      const from=coords(flight.origin),to=coords(flight.destination);if(!from||!to||routes.has(`${flight.origin}-${flight.destination}`))continue;routes.add(`${flight.origin}-${flight.destination}`);
      L.polyline([[+from.latitude,+from.longitude],[+to.latitude,+to.longitude]],{color:'#168aad',weight:1.5,dashArray:'5,7',opacity:.65}).addTo(map);
    }
    if(airports.length>1)map.fitBounds(L.latLngBounds(airports.map(a=>[+a.latitude,+a.longitude] as L.LatLngTuple)),{padding:[42,42],maxZoom:5});
    const resize=new ResizeObserver(()=>map.invalidateSize());resize.observe(ref.current);
    return()=>{resize.disconnect();map.remove();};
  },[airports,flights]);
  return <div className="map-container"><div ref={ref} className="operations-map" aria-label="Interactive map of simulated airport routes"/><span className="map-caption"><i/>SIMULATED ROUTE NETWORK</span></div>;
}
