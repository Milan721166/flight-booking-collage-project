import { mkdirSync, writeFileSync } from 'node:fs';

// Compact schema source. Relation inverses and mapped table names are generated
// together so every foreign key remains explicit in the checked-in Prisma file.
const models = {};
const add = (name, table, fields, refs = []) => { models[name] = {table, fields, refs, inverse: []}; };
add('User','users', ['email String @unique','passwordHash String','displayName String','deletedAt DateTime?']);
add('Role','roles',['name String @unique']);
add('Permission','permissions',['key String @unique','description String']);
add('UserRole','user_roles',['@@unique([userId, roleId])'],[['user','User'],['role','Role']]);
add('RolePermission','role_permissions',['@@unique([roleId, permissionId])'],[['role','Role'],['permission','Permission']]);
add('RefreshToken','refresh_tokens',['tokenHash String @unique','expiresAt DateTime','revokedAt DateTime?'],[['user','User']]);
add('Airport','airports',['iata String @unique @db.Char(3)','icao String @unique @db.Char(4)','name String','timezone String','latitude Decimal @db.Decimal(9,6)','longitude Decimal @db.Decimal(9,6)','country String']);
add('Terminal','terminals',['code String','capacity Int','@@unique([airportId, code])'],[['airport','Airport']]);
add('Concourse','concourses',['code String','@@unique([terminalId, code])'],[['terminal','Terminal']]);
add('Gate','gates',['code String','category String','boardingBridge Boolean @default(true)','status ResourceStatus @default(AVAILABLE)','@@unique([terminalId, code])'],[['terminal','Terminal'],['concourse','Concourse',true]]);
add('Runway','runways',['code String','lengthMeters Int','status ResourceStatus @default(AVAILABLE)','@@unique([airportId, code])'],[['airport','Airport']]);
add('Taxiway','taxiways',['code String','status ResourceStatus @default(AVAILABLE)','@@unique([airportId, code])'],[['airport','Airport']]);
add('ParkingStand','parking_stands',['code String','status ResourceStatus @default(AVAILABLE)','@@unique([airportId, code])'],[['airport','Airport']]);
add('Airline','airlines',['code String @unique','name String','country String','contactEmail String?','logoUrl String?']);
add('AircraftType','aircraft_types',['code String @unique','manufacturer String','model String','category String','seatingCapacity Int','turnaroundMinutes Int @default(45)']);
add('Aircraft','aircraft',['registration String @unique','status ResourceStatus @default(AVAILABLE)'],[['airline','Airline'],['type','AircraftType']]);
add('AircraftMaintenance','aircraft_maintenance',['startsAt DateTime','endsAt DateTime','description String','approved Boolean @default(false)','@@index([aircraftId, startsAt, endsAt])'],[['aircraft','Aircraft']]);
add('Flight','flights',['number String','international Boolean @default(false)','@@unique([airlineId, number])'],[['airline','Airline'],['origin','Airport'],['destination','Airport']]);
add('FlightSchedule','flight_schedules',['scheduledDeparture DateTime','scheduledArrival DateTime','estimatedDeparture DateTime?','estimatedArrival DateTime?','status FlightStatus @default(SCHEDULED)','recurrenceRule String?','version Int @default(0)','@@index([scheduledDeparture, status])','@@unique([flightId, scheduledDeparture])'],[['flight','Flight']]);
add('FlightStatusHistory','flight_status_history',['status FlightStatus','reason String?','occurredAt DateTime @default(now())'],[['schedule','FlightSchedule'],['actor','User',true]]);
add('FlightAllocation','flight_allocations',['active Boolean @default(true)','@@index([scheduleId, active])'],[['schedule','FlightSchedule'],['aircraft','Aircraft'],['gate','Gate'],['runway','Runway']]);
add('ResourceReservation','resource_reservations',['startsAt DateTime','endsAt DateTime','releasedAt DateTime?','@@index([resourceId, startsAt, endsAt])'],[['resource','ReservableResource'],['schedule','FlightSchedule',true],['maintenance','MaintenanceSchedule',true]]);
add('ReservableResource','reservable_resources',['version Int @default(0)'],[['aircraft','Aircraft',true,true],['gate','Gate',true,true],['runway','Runway',true,true],['staff','Staff',true,true]]);
add('SchedulingConflict','scheduling_conflicts',['kind String','severity String','explanation String @db.Text','suggestions Json','resolvedAt DateTime?','resolution String?'],[['schedule','FlightSchedule'],['resolvedBy','User',true]]);
add('OptimizationRun','optimization_runs',['score Decimal @db.Decimal(5,2)','rules Json','recommendations Json','explanation String @db.Text','appliedAt DateTime?'],[['schedule','FlightSchedule'],['requestedBy','User']]);
add('Passenger','passengers',['email String @unique','name String','nationality String','identityCiphertext String? @db.Text','passportCiphertext String? @db.Text','specialAssistance String?','vip Boolean @default(false)','deletedAt DateTime?'],[['user','User',true,true]]);
add('Booking','bookings',['pnr String @unique @db.Char(6)','status String @default("CONFIRMED")','cancelledAt DateTime?'],[['schedule','FlightSchedule'],['createdBy','User']]);
add('Seat','seats',['number String','cabin String','@@unique([aircraftId, number])'],[['aircraft','Aircraft']]);
add('BookingPassenger','booking_passengers',['@@unique([bookingId, passengerId])'],[['booking','Booking'],['passenger','Passenger']]);
add('SeatAssignment','seat_assignments',['@@unique([scheduleId, seatId])'],[['schedule','FlightSchedule'],['seat','Seat'],['bookingPassenger','BookingPassenger',false,true]]);
add('CheckIn','check_ins',['checkedInAt DateTime @default(now())','counter String?'],[['bookingPassenger','BookingPassenger',false,true]]);
add('BoardingPass','boarding_passes',['tokenHash String @unique','expiresAt DateTime'],[['checkIn','CheckIn',false,true]]);
add('BoardingEvent','boarding_events',['occurredAt DateTime @default(now())','accepted Boolean','reason String?'],[['boardingPass','BoardingPass'],['verifiedBy','User']]);
add('Baggage','baggage',['tag String @unique','weightKg Decimal @db.Decimal(6,2)','status String','transfer Boolean @default(false)'],[['bookingPassenger','BookingPassenger']]);
add('BaggageScan','baggage_scans',['location String','status String','scannedAt DateTime @default(now())'],[['baggage','Baggage'],['scannedBy','User']]);
add('BaggageReconciliation','baggage_reconciliation',['status String','notes String?','reconciledAt DateTime?'],[['baggage','Baggage'],['schedule','FlightSchedule']]);
add('GroundEquipment','ground_equipment',['code String @unique','kind String','status ResourceStatus @default(AVAILABLE)'],[['airport','Airport']]);
add('TurnaroundChecklist','turnaround_checklists',['name String'],[['schedule','FlightSchedule',false,true]]);
add('GroundTask','ground_tasks',['name String','status String @default("PENDING")','dueAt DateTime','completedAt DateTime?'],[['checklist','TurnaroundChecklist'],['assignedTo','Staff',true],['equipment','GroundEquipment',true]]);
add('GroundTaskDependency','ground_task_dependencies',['@@unique([taskId, prerequisiteId])'],[['task','GroundTask'],['prerequisite','GroundTask']]);
add('TurnaroundEvent','turnaround_events',['kind String','occurredAt DateTime @default(now())','details Json'],[['checklist','TurnaroundChecklist']]);
add('Department','departments',['name String','@@unique([airportId, name])'],[['airport','Airport']]);
add('Staff','staff',['employeeNumber String @unique','qualifications Json','deletedAt DateTime?'],[['user','User',false,true],['department','Department']]);
add('Shift','shifts',['startsAt DateTime','endsAt DateTime'],[['department','Department']]);
add('StaffAssignment','staff_assignments',['startsAt DateTime','endsAt DateTime','duty String','@@index([staffId, startsAt, endsAt])'],[['staff','Staff'],['shift','Shift'],['schedule','FlightSchedule',true]]);
add('Attendance','attendance',['clockIn DateTime','clockOut DateTime?'],[['staff','Staff'],['shift','Shift']]);
add('LeaveRequest','leave_requests',['startsAt DateTime','endsAt DateTime','status String @default("PENDING")'],[['staff','Staff']]);
add('MaintenanceSchedule','maintenance_schedules',['startsAt DateTime','endsAt DateTime','kind String','status String @default("DRAFT")','description String'],[['resource','ReservableResource']]);
add('MaintenanceRecord','maintenance_records',['notes String @db.Text','completedAt DateTime','cost Decimal @db.Decimal(12,2)'],[['maintenance','MaintenanceSchedule'],['engineer','Staff']]);
add('DelayPrediction','delay_predictions',['riskScore Decimal @db.Decimal(5,2)','explanation Json','modelVersion String','generatedAt DateTime @default(now())'],[['schedule','FlightSchedule']]);
add('DemandForecast','demand_forecasts',['forecastDate DateTime @db.Date','passengers Int','method String','assumptions Json'],[['airport','Airport']]);
add('OperationalMetric','operational_metrics',['periodStart DateTime','periodEnd DateTime','kind String','value Decimal @db.Decimal(14,4)','@@unique([airportId, periodStart, kind])'],[['airport','Airport']]);
add('Notification','notifications',['kind String','message String','readAt DateTime?'],[['user','User']]);
add('AuditLog','audit_logs',['action String','entityType String','entityId String','metadata Json','@@index([entityType, entityId])'],[['actor','User',true]]);
add('SystemSetting','system_settings',['key String @unique','value Json']);
add('FinancialEntry','financial_entries',['kind String','amount Decimal @db.Decimal(12,2)','currency String @db.Char(3)','occurredAt DateTime','description String'],[['airport','Airport'],['schedule','FlightSchedule',true]]);
for (const [name,m] of Object.entries(models)) for (const [field,target,optional,unique] of m.refs) {
  models[target].inverse.push(`${name[0].toLowerCase()+name.slice(1)}_${field} ${name}${unique ? '?' : '[]'} @relation("${name}_${field}")`);
}
let schema = `// Generated by scripts/build-schema.mjs. Commit schema and SQL together.\ngenerator client {\n  provider = "prisma-client-js"\n}\ndatasource db {\n  provider = "mysql"\n  url = env("DATABASE_URL")\n}\nenum ResourceStatus {\n AVAILABLE\n OCCUPIED\n RESERVED\n MAINTENANCE\n UNAVAILABLE\n}\nenum FlightStatus {\n SCHEDULED\n BOARDING\n DEPARTED\n ARRIVED\n DELAYED\n CANCELLED\n}\n`;
for (const [name,m] of Object.entries(models)) {
  const fields = ['id String @id @default(uuid()) @db.VarChar(36)',...m.fields,'createdAt DateTime @default(now())','updatedAt DateTime @updatedAt'];
  for (const [field,target,optional,unique] of m.refs) fields.push(`${field}Id String${optional?'?':''} ${unique?'@unique':''} @db.VarChar(36)`,`${field} ${target}${optional?'?':''} @relation("${name}_${field}", fields: [${field}Id], references: [id], onDelete: Restrict, onUpdate: Restrict)`);
  schema += `\nmodel ${name} {\n  ${[...fields,...m.inverse,`@@map("${m.table}")`].join('\n  ')}\n}\n`;
}
mkdirSync('backend/prisma', {recursive:true});
writeFileSync('backend/prisma/schema.prisma', schema);
mkdirSync('docs', {recursive:true});
writeFileSync('docs/er-diagram.mmd', 'erDiagram\n'+Object.entries(models).flatMap(([name,m])=>m.refs.map(([field,target,optional,unique])=>`  ${target} ${optional?'|o':'||'}--${unique?'o|':'o{'} ${name} : "${field}"`)).join('\n')+'\n');
console.log(`Generated ${Object.keys(models).length} relational models and ER diagram.`);
