delete from labs_daar.workspaces where expires_at<=now();
delete from labs_daar.rate_limits where created_at < now()-interval '1 hour';
