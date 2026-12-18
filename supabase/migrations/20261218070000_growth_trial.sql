-- Preserve earlier pilots. Only newly created workspaces receive a timed trial.
alter table public.businesses add column growth_trial_ends_at timestamptz;
alter table public.businesses alter column growth_trial_ends_at
  set default (now() + interval '720 hours');
