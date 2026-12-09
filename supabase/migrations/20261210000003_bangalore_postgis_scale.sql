-- Enable PostGIS spatial indexing, k-NN lookup RPC, and 100 clustered Bangalore organizations (60 donors, 40 NGOs)

create extension if not exists postgis with schema extensions;

alter table public.organizations
  add column if not exists lat double precision check (lat is null or (lat >= -90 and lat <= 90)),
  add column if not exists lng double precision check (lng is null or (lng >= -180 and lng <= 180)),
  add column if not exists location extensions.geography(Point, 4326);

create or replace function public.sync_organization_location()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.lat is not null and new.lng is not null then
    new.location := extensions.ST_SetSRID(extensions.ST_MakePoint(new.lng, new.lat), 4326)::extensions.geography;
  else
    new.location := null;
  end if;
  return new;
end;
$$;

create or replace trigger trg_sync_organization_location
  before insert or update of lat, lng on public.organizations
  for each row
  execute function public.sync_organization_location();

update public.organizations
set location = extensions.ST_SetSRID(extensions.ST_MakePoint(lng, lat), 4326)::extensions.geography
where lat is not null and lng is not null and location is null;

create index if not exists idx_organizations_location_gist
  on public.organizations using gist (location);

create or replace function public.find_nearest_ngos(
  p_lat double precision,
  p_lng double precision,
  p_limit integer default 10
)
returns table (
  id text,
  name text,
  neighborhood text,
  lat double precision,
  lng double precision,
  daily_capacity_servings integer,
  has_cold_chain_transport boolean,
  distance_km double precision
)
language sql
stable
set search_path = ''
as $$
  select
    o.id,
    o.name,
    o.neighborhood,
    o.lat,
    o.lng,
    o.daily_capacity_servings,
    o.has_cold_chain_transport,
    round((extensions.ST_Distance(
      o.location,
      extensions.ST_SetSRID(extensions.ST_MakePoint(p_lng, p_lat), 4326)::extensions.geography
    ) / 1000.0)::numeric, 2)::double precision as distance_km
  from public.organizations o
  where o.role = 'ngo'
    and o.location is not null
  order by o.location operator(extensions.<->) extensions.ST_SetSRID(extensions.ST_MakePoint(p_lng, p_lat), 4326)::extensions.geography
  limit greatest(1, least(coalesce(p_limit, 10), 100));
$$;

grant execute on function public.find_nearest_ngos(double precision, double precision, integer) to anon, authenticated;

insert into public.organizations (
  id, name, role, institution_type, neighborhood, address_label,
  contact_name, contact_phone, lat, lng, schematic_x, schematic_y,
  daily_capacity_servings, accepted_categories, dietary_capabilities,
  avoided_allergens, operating_window_label, operating_start_hour,
  operating_end_hour, has_cold_chain_transport
) values
  ('blg-donor-001', 'Empire Restaurant Indiranagar', 'donor', 'Restaurant chain', 'Indiranagar', '100 Feet Road, Indiranagar, Bengaluru', 'Kitchen Operations Lead', '+91 80 4100 2000', 12.98106, 77.65003, 22.71, 46.03, null, '{}'::text[], '{}'::text[], '{}'::text[], null, null, null, false),
  ('blg-donor-002', 'Third Wave Coffee Commissary', 'donor', 'Hostel dining hall', 'Indiranagar', '100 Feet Road, Indiranagar, Bengaluru', 'Kitchen Operations Lead', '+91 80 4101 2001', 12.98863, 77.64162, 22.00, 42.85, null, '{}'::text[], '{}'::text[], '{}'::text[], null, null, null, false),
  ('blg-donor-003', 'Nagarjuna Kitchen 100ft Rd', 'donor', 'Event caterer', 'Indiranagar', '100 Feet Road, Indiranagar, Bengaluru', 'Kitchen Operations Lead', '+91 80 4102 2002', 12.98, 77.6343, 21.37, 46.47, null, '{}'::text[], '{}'::text[], '{}'::text[], null, null, null, true),
  ('blg-donor-004', 'Toit Brewpub Kitchen', 'donor', 'Corporate cafeteria', 'Indiranagar', '100 Feet Road, Indiranagar, Bengaluru', 'Kitchen Operations Lead', '+91 80 4103 2003', 12.97193, 77.634, 21.35, 49.86, null, '{}'::text[], '{}'::text[], '{}'::text[], null, null, null, false),
  ('blg-donor-005', 'Udupi Park Kitchen', 'donor', 'Artisan bakery', 'Indiranagar', '100 Feet Road, Indiranagar, Bengaluru', 'Kitchen Operations Lead', '+91 80 4104 2004', 12.97408, 77.64544, 22.32, 48.96, null, '{}'::text[], '{}'::text[], '{}'::text[], null, null, null, false),
  ('blg-donor-006', 'Truffles Koramangala', 'donor', 'Restaurant chain', 'Koramangala', '80 Feet Road, 4th Block, Bengaluru', 'Kitchen Operations Lead', '+91 80 4105 2005', 12.93706, 77.63649, 21.56, 64.51, null, '{}'::text[], '{}'::text[], '{}'::text[], null, null, null, true),
  ('blg-donor-007', 'Meghana Foods Koramangala', 'donor', 'Hostel dining hall', 'Koramangala', '80 Feet Road, 4th Block, Bengaluru', 'Kitchen Operations Lead', '+91 80 4106 2006', 12.94414, 77.62482, 20.57, 61.53, null, '{}'::text[], '{}'::text[], '{}'::text[], null, null, null, false),
  ('blg-donor-008', 'Stanza Living Kitchen 4th Block', 'donor', 'Event caterer', 'Koramangala', '80 Feet Road, 4th Block, Bengaluru', 'Kitchen Operations Lead', '+91 80 4107 2007', 12.93763, 77.61876, 20.05, 64.27, null, '{}'::text[], '{}'::text[], '{}'::text[], null, null, null, false),
  ('blg-donor-009', 'MTR Express Koramangala', 'donor', 'Corporate cafeteria', 'Koramangala', '80 Feet Road, 4th Block, Bengaluru', 'Kitchen Operations Lead', '+91 80 4108 2008', 12.92855, 77.61801, 19.99, 68.08, null, '{}'::text[], '{}'::text[], '{}'::text[], null, null, null, true),
  ('blg-donor-010', 'Jyoti Nivas Hostel Mess', 'donor', 'Artisan bakery', 'Koramangala', '80 Feet Road, 4th Block, Bengaluru', 'Kitchen Operations Lead', '+91 80 4109 2009', 12.93136, 77.62818, 20.85, 66.90, null, '{}'::text[], '{}'::text[], '{}'::text[], null, null, null, false),
  ('blg-donor-011', 'Koshy''s Parade Kitchen', 'donor', 'Restaurant chain', 'MG Road & Ashok Nagar', 'Church Street / MG Road, Bengaluru', 'Kitchen Operations Lead', '+91 80 4110 2010', 12.97608, 77.61283, 19.55, 48.12, null, '{}'::text[], '{}'::text[], '{}'::text[], null, null, null, false),
  ('blg-donor-012', 'Chancery Pavilion Banquet', 'donor', 'Hostel dining hall', 'MG Road & Ashok Nagar', 'Church Street / MG Road, Bengaluru', 'Kitchen Operations Lead', '+91 80 4111 2011', 12.98291, 77.60437, 18.83, 45.25, null, '{}'::text[], '{}'::text[], '{}'::text[], null, null, null, true),
  ('blg-donor-013', 'Indian Coffee House Kitchen', 'donor', 'Event caterer', 'MG Road & Ashok Nagar', 'Church Street / MG Road, Bengaluru', 'Kitchen Operations Lead', '+91 80 4112 2012', 12.9768, 77.59633, 18.15, 47.82, null, '{}'::text[], '{}'::text[], '{}'::text[], null, null, null, false),
  ('blg-donor-014', 'Blossom Terrace Kitchen', 'donor', 'Corporate cafeteria', 'MG Road & Ashok Nagar', 'Church Street / MG Road, Bengaluru', 'Kitchen Operations Lead', '+91 80 4113 2013', 12.97181, 77.60235, 18.66, 49.91, null, '{}'::text[], '{}'::text[], '{}'::text[], null, null, null, false),
  ('blg-donor-015', 'Rameshwaram Central Cafe', 'donor', 'Artisan bakery', 'MG Road & Ashok Nagar', 'Church Street / MG Road, Bengaluru', 'Kitchen Operations Lead', '+91 80 4114 2014', 12.97128, 77.60869, 19.20, 50.13, null, '{}'::text[], '{}'::text[], '{}'::text[], null, null, null, true),
  ('blg-donor-016', 'Vidyarthi Bhavan Central Kitchen', 'donor', 'Restaurant chain', 'Jayanagar & Basavanagudi', '11th Main, 4th Block Jayanagar, Bengaluru', 'Kitchen Operations Lead', '+91 80 4115 2015', 12.93184, 77.58838, 17.47, 66.70, null, '{}'::text[], '{}'::text[], '{}'::text[], null, null, null, false),
  ('blg-donor-017', 'Maiyas Banquet Jayanagar', 'donor', 'Hostel dining hall', 'Jayanagar & Basavanagudi', '11th Main, 4th Block Jayanagar, Bengaluru', 'Kitchen Operations Lead', '+91 80 4116 2016', 12.93788, 77.58641, 17.30, 64.16, null, '{}'::text[], '{}'::text[], '{}'::text[], null, null, null, false),
  ('blg-donor-018', 'National College Hostel Mess', 'donor', 'Event caterer', 'Jayanagar & Basavanagudi', '11th Main, 4th Block Jayanagar, Bengaluru', 'Kitchen Operations Lead', '+91 80 4117 2017', 12.93467, 77.57433, 16.28, 65.51, null, '{}'::text[], '{}'::text[], '{}'::text[], null, null, null, true),
  ('blg-donor-019', 'MTR Lalbagh Heritage Kitchen', 'donor', 'Corporate cafeteria', 'Jayanagar & Basavanagudi', '11th Main, 4th Block Jayanagar, Bengaluru', 'Kitchen Operations Lead', '+91 80 4118 2018', 12.92315, 77.57833, 16.62, 70.35, null, '{}'::text[], '{}'::text[], '{}'::text[], null, null, null, false),
  ('blg-donor-020', 'Taaza Thindi Central Prep', 'donor', 'Artisan bakery', 'Jayanagar & Basavanagudi', '11th Main, 4th Block Jayanagar, Bengaluru', 'Kitchen Operations Lead', '+91 80 4119 2019', 12.92444, 77.58602, 17.27, 69.81, null, '{}'::text[], '{}'::text[], '{}'::text[], null, null, null, false),
  ('blg-donor-021', 'ITPL Tech Park Food Court', 'donor', 'Restaurant chain', 'Whitefield & ITPL', 'ITPL Main Road, Brookefield, Bengaluru', 'Kitchen Operations Lead', '+91 80 4120 2020', 12.98273, 77.73713, 30.12, 45.33, null, '{}'::text[], '{}'::text[], '{}'::text[], null, null, null, true),
  ('blg-donor-022', 'Sheraton Grand Convention Kitchen', 'donor', 'Hostel dining hall', 'Whitefield & ITPL', 'ITPL Main Road, Brookefield, Bengaluru', 'Kitchen Operations Lead', '+91 80 4121 2021', 12.99374, 77.73058, 29.56, 40.70, null, '{}'::text[], '{}'::text[], '{}'::text[], null, null, null, false),
  ('blg-donor-023', 'Marriott Whitefield Catering', 'donor', 'Event caterer', 'Whitefield & ITPL', 'ITPL Main Road, Brookefield, Bengaluru', 'Kitchen Operations Lead', '+91 80 4122 2022', 12.98027, 77.72163, 28.80, 46.36, null, '{}'::text[], '{}'::text[], '{}'::text[], null, null, null, false),
  ('blg-donor-024', 'Zolo Tech Hostel Commissary', 'donor', 'Corporate cafeteria', 'Whitefield & ITPL', 'ITPL Main Road, Brookefield, Bengaluru', 'Kitchen Operations Lead', '+91 80 4123 2023', 12.96852, 77.71911, 28.58, 51.29, null, '{}'::text[], '{}'::text[], '{}'::text[], null, null, null, true),
  ('blg-donor-025', 'Nandhana Palace Whitefield', 'donor', 'Artisan bakery', 'Whitefield & ITPL', 'ITPL Main Road, Brookefield, Bengaluru', 'Kitchen Operations Lead', '+91 80 4124 2024', 12.96776, 77.73255, 29.73, 51.61, null, '{}'::text[], '{}'::text[], '{}'::text[], null, null, null, false),
  ('blg-donor-026', 'Infosys Campus Dining Hub', 'donor', 'Restaurant chain', 'Electronic City', 'Hosur Road, Phase 1, Bengaluru', 'Kitchen Operations Lead', '+91 80 4125 2025', 12.84718, 77.66745, 24.19, 88.00, null, '{}'::text[], '{}'::text[], '{}'::text[], null, null, null, false),
  ('blg-donor-027', 'Lemon Tree Tech Cafeteria', 'donor', 'Hostel dining hall', 'Electronic City', 'Hosur Road, Phase 1, Bengaluru', 'Kitchen Operations Lead', '+91 80 4126 2026', 12.85318, 77.66008, 23.57, 88.00, null, '{}'::text[], '{}'::text[], '{}'::text[], null, null, null, true),
  ('blg-donor-028', 'PES South Hostel Kitchen', 'donor', 'Event caterer', 'Electronic City', 'Hosur Road, Phase 1, Bengaluru', 'Kitchen Operations Lead', '+91 80 4127 2027', 12.84899, 77.64908, 22.63, 88.00, null, '{}'::text[], '{}'::text[], '{}'::text[], null, null, null, false),
  ('blg-donor-029', 'A2B Electronic City Hub', 'donor', 'Corporate cafeteria', 'Electronic City', 'Hosur Road, Phase 1, Bengaluru', 'Kitchen Operations Lead', '+91 80 4128 2028', 12.83856, 77.65214, 22.89, 88.00, null, '{}'::text[], '{}'::text[], '{}'::text[], null, null, null, false),
  ('blg-donor-030', 'Radiant Convention Hall', 'donor', 'Artisan bakery', 'Electronic City', 'Hosur Road, Phase 1, Bengaluru', 'Kitchen Operations Lead', '+91 80 4129 2029', 12.83423, 77.66521, 24.00, 88.00, null, '{}'::text[], '{}'::text[], '{}'::text[], null, null, null, true),
  ('blg-donor-031', 'Rameshwaram Cafe HSR', 'donor', 'Restaurant chain', 'HSR Layout', '27th Main, Sector 1, Bengaluru', 'Kitchen Operations Lead', '+91 80 4130 2030', 12.91302, 77.65145, 22.83, 74.60, null, '{}'::text[], '{}'::text[], '{}'::text[], null, null, null, false),
  ('blg-donor-032', 'Leon''s Central Kitchen HSR', 'donor', 'Hostel dining hall', 'HSR Layout', '27th Main, Sector 1, Bengaluru', 'Kitchen Operations Lead', '+91 80 4131 2031', 12.9226, 77.64336, 22.14, 70.58, null, '{}'::text[], '{}'::text[], '{}'::text[], null, null, null, false),
  ('blg-donor-033', 'NIFT Hostel Dining Hall', 'donor', 'Event caterer', 'HSR Layout', '27th Main, Sector 1, Bengaluru', 'Kitchen Operations Lead', '+91 80 4132 2032', 12.9156, 77.63495, 21.43, 73.52, null, '{}'::text[], '{}'::text[], '{}'::text[], null, null, null, true),
  ('blg-donor-034', 'Sukh Sagar HSR Sector 1', 'donor', 'Corporate cafeteria', 'HSR Layout', '27th Main, Sector 1, Bengaluru', 'Kitchen Operations Lead', '+91 80 4133 2033', 12.90446, 77.63844, 21.73, 78.20, null, '{}'::text[], '{}'::text[], '{}'::text[], null, null, null, false),
  ('blg-donor-035', 'Udupi Nalapaka Caterers', 'donor', 'Artisan bakery', 'HSR Layout', '27th Main, Sector 1, Bengaluru', 'Kitchen Operations Lead', '+91 80 4134 2034', 12.90773, 77.6482, 22.56, 76.83, null, '{}'::text[], '{}'::text[], '{}'::text[], null, null, null, false),
  ('blg-donor-036', 'CTR Shri Sagar Kitchen', 'donor', 'Restaurant chain', 'Malleswaram & Rajajinagar', 'Sampige Road, Malleswaram, Bengaluru', 'Kitchen Operations Lead', '+91 80 4135 2035', 13.00654, 77.57866, 16.65, 35.33, null, '{}'::text[], '{}'::text[], '{}'::text[], null, null, null, true),
  ('blg-donor-037', 'Veena Stores Heritage Prep', 'donor', 'Hostel dining hall', 'Malleswaram & Rajajinagar', 'Sampige Road, Malleswaram, Bengaluru', 'Kitchen Operations Lead', '+91 80 4136 2036', 13.01471, 77.56892, 15.82, 31.89, null, '{}'::text[], '{}'::text[], '{}'::text[], null, null, null, false),
  ('blg-donor-038', 'IISc Student Dining Mess', 'donor', 'Event caterer', 'Malleswaram & Rajajinagar', 'Sampige Road, Malleswaram, Bengaluru', 'Kitchen Operations Lead', '+91 80 4137 2037', 13.00712, 77.56284, 15.30, 35.08, null, '{}'::text[], '{}'::text[], '{}'::text[], null, null, null, false),
  ('blg-donor-039', 'Taj Yeshwantpur Banquet', 'donor', 'Corporate cafeteria', 'Malleswaram & Rajajinagar', 'Sampige Road, Malleswaram, Bengaluru', 'Kitchen Operations Lead', '+91 80 4138 2038', 13.00011, 77.56139, 15.18, 38.03, null, '{}'::text[], '{}'::text[], '{}'::text[], null, null, null, true),
  ('blg-donor-040', 'Orion Mall Commissary', 'donor', 'Artisan bakery', 'Malleswaram & Rajajinagar', 'Sampige Road, Malleswaram, Bengaluru', 'Kitchen Operations Lead', '+91 80 4139 2039', 12.99835, 77.57593, 16.41, 38.77, null, '{}'::text[], '{}'::text[], '{}'::text[], null, null, null, false),
  ('blg-donor-041', 'Manyata Tech Park Cafeteria', 'donor', 'Restaurant chain', 'Hebbal & Manyata', 'Outer Ring Road, Nagawara, Bengaluru', 'Kitchen Operations Lead', '+91 80 4140 2040', 13.0407, 77.6332, 21.28, 20.98, null, '{}'::text[], '{}'::text[], '{}'::text[], null, null, null, false),
  ('blg-donor-042', 'Hilton Embassy Convention', 'donor', 'Hostel dining hall', 'Hebbal & Manyata', 'Outer Ring Road, Nagawara, Bengaluru', 'Kitchen Operations Lead', '+91 80 4141 2041', 13.04592, 77.62129, 20.27, 18.79, null, '{}'::text[], '{}'::text[], '{}'::text[], null, null, null, true),
  ('blg-donor-043', 'GKVK Campus Canteen', 'donor', 'Event caterer', 'Hebbal & Manyata', 'Outer Ring Road, Nagawara, Bengaluru', 'Kitchen Operations Lead', '+91 80 4142 2042', 13.04606, 77.60956, 19.27, 18.73, null, '{}'::text[], '{}'::text[], '{}'::text[], null, null, null, false),
  ('blg-donor-044', 'Paakashala Hebbal Hub', 'donor', 'Corporate cafeteria', 'Hebbal & Manyata', 'Outer Ring Road, Nagawara, Bengaluru', 'Kitchen Operations Lead', '+91 80 4143 2043', 13.03056, 77.61215, 19.49, 25.24, null, '{}'::text[], '{}'::text[], '{}'::text[], null, null, null, false),
  ('blg-donor-045', 'Country Inn Catering Kitchen', 'donor', 'Artisan bakery', 'Hebbal & Manyata', 'Outer Ring Road, Nagawara, Bengaluru', 'Kitchen Operations Lead', '+91 80 4144 2044', 13.03372, 77.62351, 20.46, 23.91, null, '{}'::text[], '{}'::text[], '{}'::text[], null, null, null, true),
  ('blg-donor-046', 'Ecospace Corporate Dining', 'donor', 'Restaurant chain', 'Marathahalli & Bellandur', 'Outer Ring Road, Bellandur, Bengaluru', 'Kitchen Operations Lead', '+91 80 4145 2045', 12.95085, 77.7101, 27.82, 58.71, null, '{}'::text[], '{}'::text[], '{}'::text[], null, null, null, false),
  ('blg-donor-047', 'Barbeque Nation Marathahalli', 'donor', 'Hostel dining hall', 'Marathahalli & Bellandur', 'Outer Ring Road, Bellandur, Bengaluru', 'Kitchen Operations Lead', '+91 80 4146 2046', 12.95827, 77.70061, 27.01, 55.60, null, '{}'::text[], '{}'::text[], '{}'::text[], null, null, null, false),
  ('blg-donor-048', 'RMZ Ecoworld Commissary', 'donor', 'Event caterer', 'Marathahalli & Bellandur', 'Outer Ring Road, Bellandur, Bengaluru', 'Kitchen Operations Lead', '+91 80 4147 2047', 12.95249, 77.69301, 26.36, 58.03, null, '{}'::text[], '{}'::text[], '{}'::text[], null, null, null, true),
  ('blg-donor-049', 'NHCE Hostel Canteen', 'donor', 'Corporate cafeteria', 'Marathahalli & Bellandur', 'Outer Ring Road, Bellandur, Bengaluru', 'Kitchen Operations Lead', '+91 80 4148 2048', 12.94052, 77.69243, 26.32, 63.05, null, '{}'::text[], '{}'::text[], '{}'::text[], null, null, null, false),
  ('blg-donor-050', 'Empire Kitchen Brookefield', 'donor', 'Artisan bakery', 'Marathahalli & Bellandur', 'Outer Ring Road, Bellandur, Bengaluru', 'Kitchen Operations Lead', '+91 80 4149 2049', 12.93993, 77.70642, 27.50, 63.30, null, '{}'::text[], '{}'::text[], '{}'::text[], null, null, null, false),
  ('blg-donor-051', 'Bheema''s Heritage Kitchen', 'donor', 'Restaurant chain', 'JP Nagar & BTM', '15th Cross, 3rd Phase JP Nagar, Bengaluru', 'Kitchen Operations Lead', '+91 80 4150 2050', 12.91011, 77.5974, 18.24, 75.83, null, '{}'::text[], '{}'::text[], '{}'::text[], null, null, null, true),
  ('blg-donor-052', 'Brahmin''s Kitchen JP Nagar', 'donor', 'Hostel dining hall', 'JP Nagar & BTM', '15th Cross, 3rd Phase JP Nagar, Bengaluru', 'Kitchen Operations Lead', '+91 80 4151 2051', 12.91796, 77.58974, 17.59, 72.53, null, '{}'::text[], '{}'::text[], '{}'::text[], null, null, null, false),
  ('blg-donor-053', 'IIMB Campus Mess', 'donor', 'Event caterer', 'JP Nagar & BTM', '15th Cross, 3rd Phase JP Nagar, Bengaluru', 'Kitchen Operations Lead', '+91 80 4152 2052', 12.90997, 77.58336, 17.04, 75.88, null, '{}'::text[], '{}'::text[], '{}'::text[], null, null, null, false),
  ('blg-donor-054', 'Third Wave Bakehouse BTM', 'donor', 'Corporate cafeteria', 'JP Nagar & BTM', '15th Cross, 3rd Phase JP Nagar, Bengaluru', 'Kitchen Operations Lead', '+91 80 4153 2053', 12.90297, 77.58308, 17.02, 78.82, null, '{}'::text[], '{}'::text[], '{}'::text[], null, null, null, true),
  ('blg-donor-055', 'Sattvam Banquet Kitchen', 'donor', 'Artisan bakery', 'JP Nagar & BTM', '15th Cross, 3rd Phase JP Nagar, Bengaluru', 'Kitchen Operations Lead', '+91 80 4154 2054', 12.90002, 77.59289, 17.85, 80.06, null, '{}'::text[], '{}'::text[], '{}'::text[], null, null, null, false),
  ('blg-donor-056', 'BMSCE Hostel Dining Hall', 'donor', 'Restaurant chain', 'Banashankari & Kengeri', '80 Feet Road, 3rd Stage, Bengaluru', 'Kitchen Operations Lead', '+91 80 4155 2055', 12.92756, 77.56145, 15.18, 68.50, null, '{}'::text[], '{}'::text[], '{}'::text[], null, null, null, false),
  ('blg-donor-057', 'SLV Ragigudda Kitchen', 'donor', 'Hostel dining hall', 'Banashankari & Kengeri', '80 Feet Road, 3rd Stage, Bengaluru', 'Kitchen Operations Lead', '+91 80 4156 2056', 12.93182, 77.54828, 14.06, 66.71, null, '{}'::text[], '{}'::text[], '{}'::text[], null, null, null, true),
  ('blg-donor-058', 'PES Ring Road Canteen', 'donor', 'Event caterer', 'Banashankari & Kengeri', '80 Feet Road, 3rd Stage, Bengaluru', 'Kitchen Operations Lead', '+91 80 4157 2057', 12.93018, 77.53801, 13.19, 67.40, null, '{}'::text[], '{}'::text[], '{}'::text[], null, null, null, false),
  ('blg-donor-059', 'Kamat Yatriniwas Kitchen', 'donor', 'Corporate cafeteria', 'Banashankari & Kengeri', '80 Feet Road, 3rd Stage, Bengaluru', 'Kitchen Operations Lead', '+91 80 4158 2058', 12.92279, 77.54254, 13.57, 70.50, null, '{}'::text[], '{}'::text[], '{}'::text[], null, null, null, false),
  ('blg-donor-060', 'Gokul Veg Caterers BSK', 'donor', 'Artisan bakery', 'Banashankari & Kengeri', '80 Feet Road, 3rd Stage, Bengaluru', 'Kitchen Operations Lead', '+91 80 4159 2059', 12.91717, 77.5528, 14.45, 72.86, null, '{}'::text[], '{}'::text[], '{}'::text[], null, null, null, true),
  ('blg-ngo-001', 'Shivajinagar Night Shelter', 'ngo', 'Community kitchen', 'Shivajinagar & Russell Market', 'Bowring Hospital Road, Shivajinagar, Bengaluru', 'Relief Coordinator', '+91 80 4160 2060', 12.98616, 77.60915, 79.24, 43.88, 125, ARRAY['cooked_meals','bakery_pastry','fresh_produce','packaged_dry','dairy_chilled']::text[], ARRAY['vegetarian','no_pork','halal']::text[], '{}'::text[], '07:00 – 22:00', 7, 22, true),
  ('blg-ngo-002', 'Mercy Home Community Kitchen', 'ngo', 'Night shelter & relief', 'Shivajinagar & Russell Market', 'Bowring Hospital Road, Shivajinagar, Bengaluru', 'Relief Coordinator', '+91 80 4161 2061', 12.99172, 77.60288, 78.70, 41.55, 160, ARRAY['cooked_meals','bakery_pastry','fresh_produce','packaged_dry','dairy_chilled']::text[], ARRAY['vegetarian']::text[], '{}'::text[], '08:00 – 23:00', 8, 23, false),
  ('blg-ngo-003', 'KR Market Relief Canteen', 'ngo', 'Hospital attendant kitchen', 'Shivajinagar & Russell Market', 'Bowring Hospital Road, Shivajinagar, Bengaluru', 'Relief Coordinator', '+91 80 4162 2062', 12.98473, 77.59764, 78.26, 44.49, 195, ARRAY['cooked_meals','bakery_pastry','fresh_produce','dairy_chilled']::text[], ARRAY['vegetarian','vegan']::text[], '{}'::text[], '06:00 – 21:00', 6, 21, true),
  ('blg-ngo-004', 'Majestic Transit Shelter', 'ngo', 'Migrant worker pantry', 'Shivajinagar & Russell Market', 'Bowring Hospital Road, Shivajinagar, Bengaluru', 'Relief Coordinator', '+91 80 4163 2063', 12.98175, 77.60581, 78.95, 45.74, 230, ARRAY['cooked_meals','bakery_pastry','fresh_produce','packaged_dry']::text[], ARRAY['vegetarian','no_pork','halal']::text[], '{}'::text[], '07:00 – 22:00', 7, 22, false),
  ('blg-ngo-005', 'DJ Halli Welfare Kitchen', 'ngo', 'Community kitchen', 'Tannery Road & DJ Halli', 'Tannery Road Cross, Frazer Town, Bengaluru', 'Relief Coordinator', '+91 80 4164 2064', 13.01396, 77.62117, 80.26, 32.21, 265, ARRAY['cooked_meals','bakery_pastry','fresh_produce','packaged_dry','dairy_chilled']::text[], ARRAY['vegetarian']::text[], ARRAY['nuts']::text[], '08:00 – 23:00', 8, 23, true),
  ('blg-ngo-006', 'Pulikeshi Nagar Youth Shelter', 'ngo', 'Night shelter & relief', 'Tannery Road & DJ Halli', 'Tannery Road Cross, Frazer Town, Bengaluru', 'Relief Coordinator', '+91 80 4165 2065', 13.01668, 77.61413, 79.66, 31.07, 90, ARRAY['cooked_meals','bakery_pastry','fresh_produce']::text[], ARRAY['vegetarian','vegan']::text[], '{}'::text[], '06:00 – 21:00', 6, 21, false),
  ('blg-ngo-007', 'KG Halli Care Foundation', 'ngo', 'Hospital attendant kitchen', 'Tannery Road & DJ Halli', 'Tannery Road Cross, Frazer Town, Bengaluru', 'Relief Coordinator', '+91 80 4166 2066', 13.01047, 77.60788, 79.13, 33.67, 125, ARRAY['cooked_meals','bakery_pastry','fresh_produce','packaged_dry','dairy_chilled']::text[], ARRAY['vegetarian','no_pork','halal']::text[], ARRAY['shellfish']::text[], '07:00 – 22:00', 7, 22, true),
  ('blg-ngo-008', 'Cox Town Community Pantry', 'ngo', 'Migrant worker pantry', 'Tannery Road & DJ Halli', 'Tannery Road Cross, Frazer Town, Bengaluru', 'Relief Coordinator', '+91 80 4167 2067', 13.00801, 77.61636, 79.85, 34.71, 160, ARRAY['cooked_meals','bakery_pastry','fresh_produce','packaged_dry','dairy_chilled']::text[], ARRAY['vegetarian']::text[], '{}'::text[], '08:00 – 23:00', 8, 23, false),
  ('blg-ngo-009', 'KR Puram Railway Relief Hub', 'ngo', 'Community kitchen', 'KR Puram & Mahadevapura', 'Old Madras Road, KR Puram, Bengaluru', 'Relief Coordinator', '+91 80 4168 2068', 13.00344, 77.6955, 86.58, 36.63, 195, ARRAY['cooked_meals','bakery_pastry','fresh_produce','dairy_chilled']::text[], ARRAY['vegetarian','vegan']::text[], '{}'::text[], '06:00 – 21:00', 6, 21, true),
  ('blg-ngo-010', 'Mahadevapura Worker Kitchen', 'ngo', 'Night shelter & relief', 'KR Puram & Mahadevapura', 'Old Madras Road, KR Puram, Bengaluru', 'Relief Coordinator', '+91 80 4169 2069', 13.00984, 77.68365, 85.57, 33.94, 230, ARRAY['cooked_meals','bakery_pastry','fresh_produce','packaged_dry']::text[], ARRAY['vegetarian','no_pork','halal']::text[], ARRAY['nuts']::text[], '07:00 – 22:00', 7, 22, false),
  ('blg-ngo-011', 'Hoodi Migrant Family Care', 'ngo', 'Hospital attendant kitchen', 'KR Puram & Mahadevapura', 'Old Madras Road, KR Puram, Bengaluru', 'Relief Coordinator', '+91 80 4170 2070', 13.00077, 77.68338, 85.55, 37.75, 265, ARRAY['cooked_meals','bakery_pastry','fresh_produce','packaged_dry','dairy_chilled']::text[], ARRAY['vegetarian']::text[], '{}'::text[], '08:00 – 23:00', 8, 23, true),
  ('blg-ngo-012', 'Benniganahalli Community Hall', 'ngo', 'Migrant worker pantry', 'KR Puram & Mahadevapura', 'Old Madras Road, KR Puram, Bengaluru', 'Relief Coordinator', '+91 80 4171 2071', 12.99719, 77.68862, 85.99, 39.25, 90, ARRAY['cooked_meals','bakery_pastry','fresh_produce']::text[], ARRAY['vegetarian','vegan']::text[], '{}'::text[], '06:00 – 21:00', 6, 21, false),
  ('blg-ngo-013', 'Madiwala Labor Welfare Shelter', 'ngo', 'Community kitchen', 'Bommanahalli & Madiwala', 'Begur Main Road, Bommanahalli, Bengaluru', 'Relief Coordinator', '+91 80 4172 2072', 12.90219, 77.6235, 80.46, 79.15, 125, ARRAY['cooked_meals','bakery_pastry','fresh_produce','packaged_dry','dairy_chilled']::text[], ARRAY['vegetarian','no_pork','halal']::text[], '{}'::text[], '07:00 – 22:00', 7, 22, true),
  ('blg-ngo-014', 'Bommanahalli Anna Dana Trust', 'ngo', 'Night shelter & relief', 'Bommanahalli & Madiwala', 'Begur Main Road, Bommanahalli, Bengaluru', 'Relief Coordinator', '+91 80 4173 2073', 12.90439, 77.61654, 79.86, 78.23, 160, ARRAY['cooked_meals','bakery_pastry','fresh_produce','packaged_dry','dairy_chilled']::text[], ARRAY['vegetarian']::text[], ARRAY['shellfish']::text[], '08:00 – 23:00', 8, 23, false),
  ('blg-ngo-015', 'Hongasandra Children Home', 'ngo', 'Hospital attendant kitchen', 'Bommanahalli & Madiwala', 'Begur Main Road, Bommanahalli, Bengaluru', 'Relief Coordinator', '+91 80 4174 2074', 12.89862, 77.61112, 79.40, 80.65, 195, ARRAY['cooked_meals','bakery_pastry','fresh_produce','dairy_chilled']::text[], ARRAY['vegetarian','vegan']::text[], ARRAY['nuts']::text[], '06:00 – 21:00', 6, 21, true),
  ('blg-ngo-016', 'Singasandra Relief Center', 'ngo', 'Migrant worker pantry', 'Bommanahalli & Madiwala', 'Begur Main Road, Bommanahalli, Bengaluru', 'Relief Coordinator', '+91 80 4175 2075', 12.89134, 77.61948, 80.11, 83.71, 230, ARRAY['cooked_meals','bakery_pastry','fresh_produce','packaged_dry']::text[], ARRAY['vegetarian','no_pork','halal']::text[], '{}'::text[], '07:00 – 22:00', 7, 22, false),
  ('blg-ngo-017', 'Peenya Industrial Worker Canteen', 'ngo', 'Community kitchen', 'Peenya & Yeshwanthpur', 'Tumkur Road, Peenya Stage II, Bengaluru', 'Relief Coordinator', '+91 80 4176 2076', 13.03019, 77.53592, 73.01, 25.39, 265, ARRAY['cooked_meals','bakery_pastry','fresh_produce','packaged_dry','dairy_chilled']::text[], ARRAY['vegetarian']::text[], '{}'::text[], '08:00 – 23:00', 8, 23, true),
  ('blg-ngo-018', 'Yeshwanthpur Freight Shelter', 'ngo', 'Night shelter & relief', 'Peenya & Yeshwanthpur', 'Tumkur Road, Peenya Stage II, Bengaluru', 'Relief Coordinator', '+91 80 4177 2077', 13.03592, 77.52843, 72.38, 22.99, 90, ARRAY['cooked_meals','bakery_pastry','fresh_produce']::text[], ARRAY['vegetarian','vegan']::text[], '{}'::text[], '06:00 – 21:00', 6, 21, false),
  ('blg-ngo-019', 'Laggere Community Kitchen', 'ngo', 'Hospital attendant kitchen', 'Peenya & Yeshwanthpur', 'Tumkur Road, Peenya Stage II, Bengaluru', 'Relief Coordinator', '+91 80 4178 2078', 13.02702, 77.51853, 71.53, 26.72, 125, ARRAY['cooked_meals','bakery_pastry','fresh_produce','packaged_dry','dairy_chilled']::text[], ARRAY['vegetarian','no_pork','halal']::text[], '{}'::text[], '07:00 – 22:00', 7, 22, true),
  ('blg-ngo-020', 'Goraguntepalya Night Care', 'ngo', 'Migrant worker pantry', 'Peenya & Yeshwanthpur', 'Tumkur Road, Peenya Stage II, Bengaluru', 'Relief Coordinator', '+91 80 4179 2079', 13.01616, 77.53251, 72.72, 31.28, 160, ARRAY['cooked_meals','bakery_pastry','fresh_produce','packaged_dry','dairy_chilled']::text[], ARRAY['vegetarian']::text[], ARRAY['nuts']::text[], '08:00 – 23:00', 8, 23, false),
  ('blg-ngo-021', 'Chamrajpet Senior Meal Trust', 'ngo', 'Community kitchen', 'Chamrajpet & Mysore Road', '5th Main, Chamrajpet, Bengaluru', 'Relief Coordinator', '+91 80 4180 2080', 12.95698, 77.56572, 75.55, 56.14, 195, ARRAY['cooked_meals','bakery_pastry','fresh_produce','dairy_chilled']::text[], ARRAY['vegetarian','vegan']::text[], ARRAY['shellfish']::text[], '06:00 – 21:00', 6, 21, true),
  ('blg-ngo-022', 'Victoria Hospital Attendant Kitchen', 'ngo', 'Night shelter & relief', 'Chamrajpet & Mysore Road', '5th Main, Chamrajpet, Bengaluru', 'Relief Coordinator', '+91 80 4181 2081', 12.96141, 77.55731, 74.83, 54.28, 230, ARRAY['cooked_meals','bakery_pastry','fresh_produce','packaged_dry']::text[], ARRAY['vegetarian','no_pork','halal']::text[], '{}'::text[], '07:00 – 22:00', 7, 22, false),
  ('blg-ngo-023', 'Goripalya Community Center', 'ngo', 'Hospital attendant kitchen', 'Chamrajpet & Mysore Road', '5th Main, Chamrajpet, Bengaluru', 'Relief Coordinator', '+91 80 4182 2082', 12.95279, 77.54936, 74.15, 57.90, 265, ARRAY['cooked_meals','bakery_pastry','fresh_produce','packaged_dry','dairy_chilled']::text[], ARRAY['vegetarian']::text[], '{}'::text[], '08:00 – 23:00', 8, 23, true),
  ('blg-ngo-024', 'Bapuji Nagar Welfare Home', 'ngo', 'Migrant worker pantry', 'Chamrajpet & Mysore Road', '5th Main, Chamrajpet, Bengaluru', 'Relief Coordinator', '+91 80 4183 2083', 12.94905, 77.55998, 75.06, 59.47, 90, ARRAY['cooked_meals','bakery_pastry','fresh_produce']::text[], ARRAY['vegetarian','vegan']::text[], '{}'::text[], '06:00 – 21:00', 6, 21, false),
  ('blg-ngo-025', 'Ejipura Community Feeding Hub', 'ngo', 'Community kitchen', 'Ejipura & Viveknagar', 'Ejipura Main Road, Koramangala, Bengaluru', 'Relief Coordinator', '+91 80 4184 2084', 12.94484, 77.63306, 81.27, 61.24, 125, ARRAY['cooked_meals','bakery_pastry','fresh_produce','packaged_dry','dairy_chilled']::text[], ARRAY['vegetarian','no_pork','halal']::text[], ARRAY['nuts']::text[], '07:00 – 22:00', 7, 22, true),
  ('blg-ngo-026', 'Viveknagar Orphanage Trust', 'ngo', 'Night shelter & relief', 'Ejipura & Viveknagar', 'Ejipura Main Road, Koramangala, Bengaluru', 'Relief Coordinator', '+91 80 4185 2085', 12.95168, 77.62385, 80.49, 58.37, 160, ARRAY['cooked_meals','bakery_pastry','fresh_produce','packaged_dry','dairy_chilled']::text[], ARRAY['vegetarian']::text[], '{}'::text[], '08:00 – 23:00', 8, 23, false),
  ('blg-ngo-027', 'Neelasandra Relief Kitchen', 'ngo', 'Hospital attendant kitchen', 'Ejipura & Viveknagar', 'Ejipura Main Road, Koramangala, Bengaluru', 'Relief Coordinator', '+91 80 4186 2086', 12.94246, 77.62029, 80.18, 62.24, 195, ARRAY['cooked_meals','bakery_pastry','fresh_produce','dairy_chilled']::text[], ARRAY['vegetarian','vegan']::text[], '{}'::text[], '06:00 – 21:00', 6, 21, true),
  ('blg-ngo-028', 'Adugodi Shelter Home', 'ngo', 'Migrant worker pantry', 'Ejipura & Viveknagar', 'Ejipura Main Road, Koramangala, Bengaluru', 'Relief Coordinator', '+91 80 4187 2087', 12.93718, 77.62547, 80.62, 64.46, 230, ARRAY['cooked_meals','bakery_pastry','fresh_produce','packaged_dry']::text[], ARRAY['vegetarian','no_pork','halal']::text[], ARRAY['shellfish']::text[], '07:00 – 22:00', 7, 22, false),
  ('blg-ngo-029', 'NIMHANS Attendant Meal Kitchen', 'ngo', 'Community kitchen', 'BTM & Wilson Garden', 'Hosur Road, Lakkasandra, Bengaluru', 'Relief Coordinator', '+91 80 4188 2088', 12.93707, 77.60053, 78.50, 64.50, 265, ARRAY['cooked_meals','bakery_pastry','fresh_produce','packaged_dry','dairy_chilled']::text[], ARRAY['vegetarian']::text[], '{}'::text[], '08:00 – 23:00', 8, 23, true),
  ('blg-ngo-030', 'Kidwai Caregiver Relief Desk', 'ngo', 'Night shelter & relief', 'BTM & Wilson Garden', 'Hosur Road, Lakkasandra, Bengaluru', 'Relief Coordinator', '+91 80 4189 2089', 12.94245, 77.59569, 78.09, 62.24, 90, ARRAY['cooked_meals','bakery_pastry','fresh_produce']::text[], ARRAY['vegetarian','vegan']::text[], ARRAY['nuts']::text[], '06:00 – 21:00', 6, 21, false),
  ('blg-ngo-031', 'Wilson Garden Night Home', 'ngo', 'Hospital attendant kitchen', 'BTM & Wilson Garden', 'Hosur Road, Lakkasandra, Bengaluru', 'Relief Coordinator', '+91 80 4190 2090', 12.9356, 77.59139, 77.73, 65.12, 125, ARRAY['cooked_meals','bakery_pastry','fresh_produce','packaged_dry','dairy_chilled']::text[], ARRAY['vegetarian','no_pork','halal']::text[], '{}'::text[], '07:00 – 22:00', 7, 22, true),
  ('blg-ngo-032', 'Tilak Nagar Family Trust', 'ngo', 'Migrant worker pantry', 'BTM & Wilson Garden', 'Hosur Road, Lakkasandra, Bengaluru', 'Relief Coordinator', '+91 80 4191 2091', 12.9333, 77.59772, 78.27, 66.09, 160, ARRAY['cooked_meals','bakery_pastry','fresh_produce','packaged_dry','dairy_chilled']::text[], ARRAY['vegetarian']::text[], '{}'::text[], '08:00 – 23:00', 8, 23, false),
  ('blg-ngo-033', 'Yelahanka Old Town Kitchen', 'ngo', 'Community kitchen', 'Yelahanka & Thanisandra', 'Jakkur Main Road, Yelahanka, Bengaluru', 'Relief Coordinator', '+91 80 4192 2092', 13.08376, 77.60898, 79.22, 12.00, 195, ARRAY['cooked_meals','bakery_pastry','fresh_produce','dairy_chilled']::text[], ARRAY['vegetarian','vegan']::text[], '{}'::text[], '06:00 – 21:00', 6, 21, true),
  ('blg-ngo-034', 'Kogilu Transit Relief Shelter', 'ngo', 'Night shelter & relief', 'Yelahanka & Thanisandra', 'Jakkur Main Road, Yelahanka, Bengaluru', 'Relief Coordinator', '+91 80 4193 2093', 13.09264, 77.59861, 78.34, 12.00, 230, ARRAY['cooked_meals','bakery_pastry','fresh_produce','packaged_dry']::text[], ARRAY['vegetarian','no_pork','halal']::text[], '{}'::text[], '07:00 – 22:00', 7, 22, false),
  ('blg-ngo-035', 'Thanisandra Migrant Care', 'ngo', 'Hospital attendant kitchen', 'Yelahanka & Thanisandra', 'Jakkur Main Road, Yelahanka, Bengaluru', 'Relief Coordinator', '+91 80 4194 2094', 13.08038, 77.59229, 77.80, 12.00, 265, ARRAY['cooked_meals','bakery_pastry','fresh_produce','packaged_dry','dairy_chilled']::text[], ARRAY['vegetarian']::text[], ARRAY['nuts']::text[], '08:00 – 23:00', 8, 23, true),
  ('blg-ngo-036', 'Byatarayanapura Seva Hall', 'ngo', 'Migrant worker pantry', 'Yelahanka & Thanisandra', 'Jakkur Main Road, Yelahanka, Bengaluru', 'Relief Coordinator', '+91 80 4195 2095', 13.07174, 77.60475, 78.86, 12.00, 90, ARRAY['cooked_meals','bakery_pastry','fresh_produce']::text[], ARRAY['vegetarian','vegan']::text[], '{}'::text[], '06:00 – 21:00', 6, 21, false),
  ('blg-ngo-037', 'Panathur Settlement Kitchen', 'ngo', 'Community kitchen', 'Panathur & Varthur', 'Panathur Main Road, Bellandur, Bengaluru', 'Relief Coordinator', '+91 80 4196 2096', 12.93612, 77.71853, 88.53, 64.90, 125, ARRAY['cooked_meals','bakery_pastry','fresh_produce','packaged_dry','dairy_chilled']::text[], ARRAY['vegetarian','no_pork','halal']::text[], '{}'::text[], '07:00 – 22:00', 7, 22, true),
  ('blg-ngo-038', 'Varthur Lake Care Shelter', 'ngo', 'Night shelter & relief', 'Panathur & Varthur', 'Panathur Main Road, Bellandur, Bengaluru', 'Relief Coordinator', '+91 80 4197 2097', 12.94485, 77.70702, 87.56, 61.23, 160, ARRAY['cooked_meals','bakery_pastry','fresh_produce','packaged_dry','dairy_chilled']::text[], ARRAY['vegetarian']::text[], '{}'::text[], '08:00 – 23:00', 8, 23, false),
  ('blg-ngo-039', 'Kadubeesanahalli Relief Hub', 'ngo', 'Hospital attendant kitchen', 'Panathur & Varthur', 'Panathur Main Road, Bellandur, Bengaluru', 'Relief Coordinator', '+91 80 4198 2098', 12.9331, 77.69968, 86.93, 66.17, 195, ARRAY['cooked_meals','bakery_pastry','fresh_produce','dairy_chilled']::text[], ARRAY['vegetarian','vegan']::text[], '{}'::text[], '06:00 – 21:00', 6, 21, true),
  ('blg-ngo-040', 'Munnekollal Community Table', 'ngo', 'Migrant worker pantry', 'Panathur & Varthur', 'Panathur Main Road, Bellandur, Bengaluru', 'Relief Coordinator', '+91 80 4199 2099', 12.92767, 77.70946, 87.76, 68.45, 230, ARRAY['cooked_meals','bakery_pastry','fresh_produce','packaged_dry']::text[], ARRAY['vegetarian','no_pork','halal']::text[], ARRAY['nuts']::text[], '07:00 – 22:00', 7, 22, false)
on conflict (id) do nothing;
