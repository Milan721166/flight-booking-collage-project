import { describe,expect,it } from 'vitest';
import { validateRuntimeConnections } from '../src/config/validate-runtime.js';
const valid={DATABASE_URL:'mysql://demo:private@example.test:3306/demo',JWT_SECRET:'test-only-private-secret-with-more-than-32-characters'};
describe('deployment connection settings',()=>{
 it('accepts settings supplied by the deployment environment',()=>expect(()=>validateRuntimeConnections(valid)).not.toThrow());
 it('explains a missing database setting before Prisma starts',()=>expect(()=>validateRuntimeConnections({...valid,DATABASE_URL:''})).toThrow('DATABASE_URL is required'));
 it('rejects the old Compose database placeholders',()=>expect(()=>validateRuntimeConnections({...valid,DATABASE_URL:'mysql://YOUR_DB_USER:YOUR_DB_PASSWORD@YOUR_DB_HOST:3306/YOUR_DB_NAME'})).toThrow('example values'));
 it('rejects the old placeholder JWT secret even when it is long enough',()=>expect(()=>validateRuntimeConnections({...valid,JWT_SECRET:'replace-with-a-random-private-secret-of-at-least-32-characters'})).toThrow('example value'));
 it('rejects short secrets',()=>expect(()=>validateRuntimeConnections({...valid,JWT_SECRET:'short'})).toThrow('at least 32 characters'));
 it('rejects an incompatible database URL',()=>expect(()=>validateRuntimeConnections({...valid,DATABASE_URL:'postgresql://demo:private@example.test/demo'})).toThrow('MySQL'));
});
