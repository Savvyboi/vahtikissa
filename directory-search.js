import { fetchJSONWithTimeout } from './app-utils.js';
import { findOrganizations } from './organization-data.js';

let directory;
export function organizationDirectory() {
  return directory ||= fetchJSONWithTimeout('./data/finance/org_loop_index.json',{timeout:5000})
    .catch(error=>{directory=null; throw error;});
}

export async function addOrganizationResults(rows,query,ui) {
  const { rows: organizations } = await organizationDirectory();
  for (const org of findOrganizations(organizations,query).slice(0,5)) {
    rows.push({href:'#/organisaatio/'+org.id,title:org.name,type:ui('Organisaatio','Organisation','Organization')+' · '+org.id});
  }
}
