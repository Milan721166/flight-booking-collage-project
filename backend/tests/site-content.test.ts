import { beforeEach,describe,expect,it,vi } from 'vitest';
const {findUnique}=vi.hoisted(()=>({findUnique:vi.fn()}));
vi.mock('../src/database/client.js',()=>({db:{systemSetting:{findUnique}}}));
import { getSite } from '../src/modules/admin/content.js';

describe('website content with an admin-only database',()=>{
 beforeEach(()=>findUnique.mockReset());
 it('returns default content without writing settings or inventing flights or destinations',async()=>{
  findUnique.mockResolvedValue(null);
  const site=await getSite();
  expect(site.hero.title).toBe('Great journeys.');
  expect(site.destinations).toEqual([]);
  expect(findUnique).toHaveBeenCalledWith({where:{key:'booking-site'}});
 });
 it('uses saved admin content when available',async()=>{
  findUnique.mockResolvedValue(null);
  const site=await getSite();
  site.brand.name='My Airline';
  findUnique.mockResolvedValue({value:site});
  expect((await getSite()).brand.name).toBe('My Airline');
 });
});
