-- AgentProof: contact duplicates by person, not only by email.
-- HubSpot enforces unique contact emails (it merges them on import), so real contact duplicates
-- are the same person under another address or with no email. The scan engine now also writes
-- key_type 'person_key' = SHA-256 of normalised "first last|company" for contacts that have all
-- three. finalize_scan already matches non-'name_norm' keys exactly, so only the check changes.

alter table public.scan_dup_key drop constraint scan_dup_key_key_type_check;
alter table public.scan_dup_key add constraint scan_dup_key_key_type_check
  check (key_type in ('email_hash', 'domain_hash', 'name_norm', 'person_key'));

update public.check_config
   set description = 'Contacts matched on email, or on the same first name, last name and company; '
                  || 'companies on domain and similar name.'
 where check_id = 'duplicates';
