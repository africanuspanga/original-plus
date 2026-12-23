-- The database user the website signs in as. Run once, after 0001.
-- scripts/setup-db.mjs fills in the password. It is never saved in this file.
begin;

create role originalplus_app login password '__PASSWORD__'
  nosuperuser nocreatedb nocreaterole noinherit noreplication connection limit 20;
alter role originalplus_app set search_path = originalplus;
alter role originalplus_app set statement_timeout = '20s';

grant usage on schema originalplus to originalplus_app;
grant select, insert, update, delete on all tables in schema originalplus to originalplus_app;
grant usage, select on all sequences in schema originalplus to originalplus_app;

revoke all on all functions in schema originalplus from public;
grant execute on all functions in schema originalplus to originalplus_app;

commit;
