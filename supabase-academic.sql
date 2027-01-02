-- ProjectHub: lets the site read what the academic engine publishes.
-- The tables themselves belong to the engine (supabase/schema.sql in its own repo): run that first.
-- Apply this file once in the Supabase SQL editor. Do NOT apply automatically. Safe to run twice.
--
-- The HQ admin can read the plan and which sessions are done. Nobody can read the tutor's
-- instructions (they hold worked answers) or write anything: that goes through the
-- academic-tutor Edge Function.

revoke all on public.academic_progress, public.academic_recordings, public.academic_items,
	public.academic_plan, public.academic_sessions from anon, authenticated;

grant select on public.academic_plan to authenticated;
grant select (session_id, course_id, topic_id, activity, day, status, started_at, ended_at, collected_at)
	on public.academic_sessions to authenticated;

drop policy if exists "academic_plan admin" on public.academic_plan;
create policy "academic_plan admin" on public.academic_plan for select to authenticated
	using ((select public.hq_is_admin()));

drop policy if exists "academic_sessions admin" on public.academic_sessions;
create policy "academic_sessions admin" on public.academic_sessions for select to authenticated
	using ((select public.hq_is_admin()));
