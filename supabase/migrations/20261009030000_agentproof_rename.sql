-- AgentProof: rename leftover "ReadyCRM" identifiers in the database.
-- (20261009000000_readycrm_init.sql keeps its name: it is already applied.)
select cron.unschedule('readycrm-retention-sweep');
select cron.schedule('agentproof-retention-sweep', '15 2 * * *', 'select private.retention_sweep()');
