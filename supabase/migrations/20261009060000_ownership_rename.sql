-- AgentProof: "Adoption" becomes "Ownership & activity", and contacts only count as unowned
-- from sales-qualified lead onwards (subscribers and marketing leads usually have no owner yet).
-- The stage list is data, so it can be changed per deployment without code changes.

update public.check_config
   set name = 'Ownership & activity',
       description = 'Records with no owner (contacts only from sales-qualified lead onwards), '
                  || 'and open deals with no activity in N days.',
       params = params || '{"contact_owner_stages": ["salesqualifiedlead", "opportunity", "customer", "evangelist"]}'::jsonb
 where check_id = 'adoption';
