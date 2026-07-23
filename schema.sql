-- Run this in Supabase: Dashboard > SQL Editor > New Query > paste > Run

create table if not exists users (
  id bigint generated always as identity primary key,
  phone text unique not null,
  name text,
  interests text[] default '{}',
  age_range text,
  area text,
  looking_for text,
  channel text default 'web',
  created_at timestamptz default now()
);

create table if not exists events (
  id bigint generated always as identity primary key,
  title text not null,
  tags text[] default '{}',
  age_range text,
  area text,
  datetime text,
  capacity int,
  description text,
  checkin_code text unique,
  created_at timestamptz default now()
);

create table if not exists rsvps (
  id bigint generated always as identity primary key,
  phone text not null,
  event_id bigint references events(id) not null,
  status text default 'confirmed',
  checkin_status boolean default false,
  created_at timestamptz default now()
);

-- Seed events — same sample data as before. Edit/replace with your real events.
insert into events (title, tags, age_range, area, datetime, capacity, description, checkin_code)
values
  ('Sundowner Mixer', array['music','food'], '25-30', 'Kilimani', 'Fri 7:00 PM', 40, 'Rooftop mixer, live DJ, singles-friendly.', 'MEYZ'),
  ('Hike & Chill', array['outdoors','hiking'], '25-36', 'Karura', 'Sat 9:00 AM', 25, 'Guided forest hike + coffee after.', 'WHHW'),
  ('Trivia Night', array['games','food'], '18-30', 'Westlands', 'Fri 8:00 PM', 30, 'Team trivia, mixed pairing rounds.', 'FADC'),
  ('Faith & Fellowship Mixer', array['faith','community'], '25-37', 'Kilimani', 'Sun 4:00 PM', 50, 'Community meet-and-greet after service.', 'FCM1'),
  ('Salsa Social', array['dance','music'], '22-34', 'Westlands', 'Sat 7:00 PM', 35, 'Beginner-friendly salsa night.', 'SLS2'),
  ('Football Watch Party', array['sports','football'], '18-36', 'Kilimani', 'Sat 3:00 PM', 45, 'Big screen, mixed-fan seating to encourage mingling.', 'FWP3')
on conflict (checkin_code) do nothing;

-- For the hackathon, keep RLS off so your backend's service role key has
-- full access with zero extra setup. If you later expose the frontend
-- directly to Supabase (skipping your Express API), you'd want to enable
-- RLS + policies instead — not needed for the "backend as single source
-- of truth" approach this project uses.
alter table users disable row level security;
alter table events disable row level security;
alter table rsvps disable row level security;
