-- =============================================================================
-- DuoPlanner auth user bootstrap
-- Creates/updates the two partner users in auth.users and syncs profiles.
-- Run AFTER supabase/schema.sql
-- =============================================================================

create extension if not exists "pgcrypto";

do $$
declare
  target record;
  target_user_id uuid;
  auth_instance_id uuid := '00000000-0000-0000-0000-000000000000';
begin
  for target in
    select *
    from (
      values
        ('trae.james@gmail.com', 'trae', 'Trae', '#3b82f6', 'Lockedin'),
        ('kaspar.minumets@gmail.com', 'kaspar', 'Kaspar', '#8b5cf6', 'Lockedin')
    ) as t(email, username, display_name, avatar_color, plain_password)
  loop
    select u.id
    into target_user_id
    from auth.users u
    where lower(u.email) = lower(target.email)
    limit 1;

    if target_user_id is null then
      insert into auth.users (
        instance_id,
        id,
        aud,
        role,
        email,
        encrypted_password,
        email_confirmed_at,
        confirmation_token,
        email_change,
        email_change_token_new,
        recovery_token,
        raw_app_meta_data,
        raw_user_meta_data,
        created_at,
        updated_at
      )
      values (
        auth_instance_id,
        gen_random_uuid(),
        'authenticated',
        'authenticated',
        target.email,
        crypt(target.plain_password, gen_salt('bf')),
        now(),
        '',
        '',
        '',
        '',
        jsonb_build_object('provider', 'email', 'providers', array['email']),
        jsonb_build_object('username', target.username),
        now(),
        now()
      )
      returning id into target_user_id;
    else
      update auth.users
      set encrypted_password = crypt(target.plain_password, gen_salt('bf')),
          instance_id = coalesce(instance_id, auth_instance_id),
          aud = 'authenticated',
          role = 'authenticated',
          email_confirmed_at = coalesce(email_confirmed_at, now()),
          confirmation_token = '',
          email_change = '',
          email_change_token_new = '',
          recovery_token = '',
          raw_app_meta_data = jsonb_build_object('provider', 'email', 'providers', array['email']),
          raw_user_meta_data = jsonb_build_object('username', target.username),
          updated_at = now()
      where id = target_user_id;
    end if;

    insert into auth.identities (
      id,
      provider_id,
      user_id,
      identity_data,
      provider,
      created_at,
      updated_at,
      last_sign_in_at
    )
    select
      gen_random_uuid(),
      u.email,
      u.id,
      jsonb_build_object(
        'sub', u.id::text,
        'email', u.email,
        'email_verified', true
      ),
      'email',
      now(),
      now(),
      now()
    from auth.users u
    where u.id = target_user_id
      and not exists (
        select 1
        from auth.identities i
        where i.user_id = u.id
          and i.provider = 'email'
      );
  end loop;
end
$$;

insert into public.profiles (id, username, display_name, avatar_color)
select u.id, m.username, m.display_name, m.avatar_color
from auth.users u
join (
  values
    ('trae.james@gmail.com', 'trae', 'Trae', '#3b82f6'),
    ('kaspar.minumets@gmail.com', 'kaspar', 'Kaspar', '#8b5cf6')
) as m(email, username, display_name, avatar_color)
  on lower(u.email) = lower(m.email)
on conflict (id) do update
  set username = excluded.username,
      display_name = excluded.display_name,
      avatar_color = excluded.avatar_color;

-- quick verification
select id, email, email_confirmed_at
from auth.users
where lower(email) in ('trae.james@gmail.com', 'kaspar.minumets@gmail.com')
order by email;


