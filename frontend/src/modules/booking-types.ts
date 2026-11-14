export type PublicFlight = { id:string; number:string; airline:string; airlineCode:string; logoUrl:string|null; origin:string; originName:string; destination:string; destinationName:string; departure:string; arrival:string; estimatedDeparture:string|null; status:string; aircraft:string|null; gate:string|null; terminal:string|null; availableSeats:number; reservedSeats:number };
export type FlightSearch = { airports:{ id:string; iata:string; name:string; country:string }[]; flights:PublicFlight[]; dates:string[]; simulationTime:string; simulation:boolean };
export type SeatInventory = { flight:PublicFlight; seats:{ id:string; number:string; available:boolean; cabin:string }[]; columns:string[] };
export type Reservation = { pnr:string; status:string; createdAt:string; flight:PublicFlight; passenger:{ name:string; email:string; nationality:string }; seat:string|null; simulation:boolean };
export type Confirmation = { booking:Reservation; accessToken:string };
