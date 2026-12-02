create table if not exists public.profiles (
    id uuid primary key references auth.users (id) on delete cascade,
    full_name text not null default '',
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create table if not exists public.subjects (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references public.profiles (id) on delete cascade,
    code text not null,
    name text not null,
    instructor text not null,
    difficulty text not null check (difficulty in ('Easy', 'Medium', 'Hard')),
    hours_per_week numeric(4, 1) not null
        check (hours_per_week between 0.5 and 40),
    description text not null,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    constraint subjects_user_id_unique unique (user_id, id)
);

create table if not exists public.tasks (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references public.profiles (id) on delete cascade,
    subject_id uuid,
    title text not null,
    description text not null,
    subject text not null,
    type text not null check (type in ('Assignment', 'Exam', 'Study', 'Project')),
    priority text not null check (priority in ('High', 'Medium', 'Low')),
    start_date date,
    deadline date not null,
    duration numeric(4, 1) not null check (duration between 0.5 and 100),
    status text not null check (status in ('Pending', 'In Progress', 'Completed')),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    constraint tasks_user_subject_fk
        foreign key (user_id, subject_id)
        references public.subjects (user_id, id)
        on delete set null (subject_id)
);

create index if not exists tasks_user_id_idx on public.tasks (user_id);
create index if not exists tasks_subject_id_idx on public.tasks (subject_id);

create or replace function public.schedule_genius_set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
    new.updated_at = now();
    return new;
end;
$$;

drop trigger if exists schedule_genius_profiles_set_updated_at on public.profiles;
create trigger schedule_genius_profiles_set_updated_at
before update on public.profiles
for each row execute function public.schedule_genius_set_updated_at();

drop trigger if exists schedule_genius_subjects_set_updated_at on public.subjects;
create trigger schedule_genius_subjects_set_updated_at
before update on public.subjects
for each row execute function public.schedule_genius_set_updated_at();

drop trigger if exists schedule_genius_tasks_set_updated_at on public.tasks;
create trigger schedule_genius_tasks_set_updated_at
before update on public.tasks
for each row execute function public.schedule_genius_set_updated_at();

create or replace function public.schedule_genius_handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    insert into public.profiles (id, full_name)
    values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', ''))
    on conflict (id) do nothing;
    return new;
end;
$$;

drop trigger if exists schedule_genius_auth_user_created on auth.users;
create trigger schedule_genius_auth_user_created
after insert on auth.users
for each row execute function public.schedule_genius_handle_new_auth_user();

insert into public.profiles (id, full_name)
select id, coalesce(raw_user_meta_data ->> 'full_name', '')
from auth.users
on conflict (id) do nothing;

alter table public.profiles enable row level security;
alter table public.subjects enable row level security;
alter table public.tasks enable row level security;

revoke all on table public.profiles, public.subjects, public.tasks from anon;
grant select, insert, update, delete
    on table public.profiles, public.subjects, public.tasks
    to authenticated;

drop policy if exists schedule_genius_profiles_access_own on public.profiles;
create policy schedule_genius_profiles_access_own
on public.profiles
for all
to authenticated
using ((select auth.uid()) = id)
with check ((select auth.uid()) = id);

drop policy if exists schedule_genius_subjects_access_own on public.subjects;
create policy schedule_genius_subjects_access_own
on public.subjects
for all
to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

drop policy if exists schedule_genius_tasks_access_own on public.tasks;
create policy schedule_genius_tasks_access_own
on public.tasks
for all
to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);
