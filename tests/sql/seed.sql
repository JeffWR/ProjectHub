insert into auth.users (id, email) values ('11111111-1111-1111-1111-111111111111','jeff@x'),('22222222-2222-2222-2222-222222222222','friend@x'),('33333333-3333-3333-3333-333333333333','other@x');
insert into hq_owners (user_id) values ('11111111-1111-1111-1111-111111111111');
insert into tasks (user_id, title) values ('11111111-1111-1111-1111-111111111111','jeff task'),('22222222-2222-2222-2222-222222222222','friend task');
insert into pomodoro_sessions (user_id, duration) values ('11111111-1111-1111-1111-111111111111',25);
insert into focus_sessions (user_id, duration_minutes) values ('22222222-2222-2222-2222-222222222222',25);
insert into hq_agents (user_id, name) values ('11111111-1111-1111-1111-111111111111','coach');
