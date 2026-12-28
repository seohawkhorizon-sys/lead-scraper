import {db, fail, target} from '../../../lib/core';

export async function GET() {
  try {
    const {data, error} = await db().from('leads').select('*').order('updated_at', {ascending: false}).limit(1000);
    if (error) throw error;
    return Response.json(data);
  } catch (error) {
    return fail(error);
  }
}

export async function PATCH(req) {
  try {
    const {url, status, outreach} = await req.json();
    target(url);
    const patch = {};
    if (['candidate', 'review', 'skip', 'qualified'].includes(status)) {
      if (['candidate', 'qualified'].includes(status)) {
        const {data, error} = await db().from('leads').select('location_verification').eq('url', url).single();
        if (error) throw error;
        if (data.location_verification !== 'verified') {
          throw Error('Only leads with a verified location can be marked candidate or qualified');
        }
      }
      patch.status = status;
    }
    if (['new', 'contacted', 'replied', 'closed'].includes(outreach)) patch.outreach = outreach;
    if (!Object.keys(patch).length) throw Error('No valid lead fields to update');
    const {error} = await db().from('leads').update(patch).eq('url', url);
    if (error) throw error;
    return Response.json({ok: true});
  } catch (error) {
    return fail(error);
  }
}
