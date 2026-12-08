-- Idempotent baseline demonstration records for ZeroWaste

insert into public.organizations (
  id, name, role, institution_type, neighborhood, address_label, contact_name, contact_phone,
  schematic_x, schematic_y, daily_capacity_servings, accepted_categories, dietary_capabilities,
  avoided_allergens, operating_window_label, operating_start_hour, operating_end_hour, has_cold_chain_transport
) values
  ('donor-deccan', 'Deccan Culinary Commissary', 'donor', 'Institutional kitchen', 'Central Market District', '42 Millers Rd, Loading Bay B', 'Rohan Deshmukh', '+91 80 4120 3310 (Demo)', 18, 22, null, '{}', '{}', '{}', null, null, null, false),
  ('donor-northgate', 'Northgate Residence Dining', 'donor', 'University hostel mess', 'North Campus Corridor', 'Block 4 Refectory, Northgate', 'Meera Nair', '+91 80 4120 7782 (Demo)', 22, 46, null, '{}', '{}', '{}', null, null, null, false),
  ('donor-civic', 'Civic Convention Catering', 'donor', 'Event catering', 'Exhibition Grounds', 'East Pavilion Kitchen Gate 3', 'Arjun Kulkarni', '+91 80 4120 9045 (Demo)', 15, 70, null, '{}', '{}', '{}', null, null, null, false),
  ('donor-aurelia', 'Aurelia Artisan Bakery', 'donor', 'Commercial bakery', 'Old Foundry Quarter', '18 Guildhall Lane, Rear Service Door', 'Clara Joseph', '+91 80 4120 1190 (Demo)', 24, 86, null, '{}', '{}', '{}', null, null, null, false),
  ('ngo-seva', 'Seva Community Kitchen', 'ngo', 'Community meal center', 'Station East', '14 Railway Colony Rd', 'Lakshmi Rao', '+91 80 4890 1201 (Demo)', 76, 20, 180, array['cooked_meals', 'fresh_produce', 'bakery_pastry', 'packaged_dry'], array['vegetarian', 'vegan', 'halal_friendly'], array['shellfish'], '07:00 – 22:30', 7, 22, true),
  ('ngo-harborview', 'Harborview Shelter Network', 'ngo', 'Transitional housing dining', 'Dockyard Ward', '91 Pier Avenue', 'Daniel Thomas', '+91 80 4890 4420 (Demo)', 82, 44, 220, array['cooked_meals', 'bakery_pastry', 'dairy_chilled', 'packaged_dry'], array['vegetarian', 'halal_friendly'], '{}', '06:30 – 23:00', 6, 23, true),
  ('ngo-eastside', 'Eastside Youth Pantry', 'ngo', 'Neighborhood pantry', 'Indira Ward', '7th Cross Community Hall', 'Farah Siddiqui', '+91 80 4890 6512 (Demo)', 74, 68, 110, array['bakery_pastry', 'fresh_produce', 'packaged_dry'], array['vegetarian', 'jain_friendly', 'gluten_free'], array['nuts'], '08:00 – 20:00', 8, 20, false),
  ('ngo-mercy', 'Mercy Neighborhood Dining', 'ngo', 'Evening meal outreach', 'South Canal', '5 Canal Embankment', 'Samuel Abraham', '+91 80 4890 8874 (Demo)', 85, 86, 140, array['cooked_meals', 'fresh_produce', 'bakery_pastry'], array['vegetarian', 'vegan'], array['shellfish'], '09:00 – 21:30', 9, 21, true)
on conflict (id) do nothing;

insert into public.donations (
  id, donor_id, title, category, quantity_value, quantity_unit, total_servings, remaining_servings,
  prepared_at, pickup_window_start, pickup_window_end, expires_at, storage_condition,
  allergens, dietary_tags, location_label, handling_notes, status, screening, created_at, updated_at
) values
  (
    'don-101', 'donor-deccan', 'Steamed rice, lentil dal & roasted vegetables', 'cooked_meals', 26, 'kg', 90, 90,
    now() - interval '65 minutes', now() + interval '15 minutes', now() + interval '120 minutes', now() + interval '140 minutes',
    'hot_held_above_60c', array['soy'], array['vegetarian', 'vegan'], '42 Millers Rd, Loading Bay B',
    'Sealed in 4 stainless Gastronorm pans inside insulated Cambro carriers. Reheat above 74 °C prior to service.',
    'available',
    jsonb_build_object(
      'id', 'scr-101',
      'evaluatedAt', now() - interval '25 minutes',
      'outcome', 'eligible_for_consideration',
      'summary', 'Eligible for redistribution consideration under configured preliminary screening rules.',
      'disclaimer', 'Simulated preliminary screening under configured threshold rules only. Software screening does not guarantee food safety; qualified human inspection is required prior to collection and distribution.',
      'rules', jsonb_build_array(
        jsonb_build_object('ruleId', 'storage_category_match', 'label', 'Storage & category alignment', 'status', 'pass', 'detail', 'Hot-held (≥ 60 °C) aligns with cooked meal criteria.'),
        jsonb_build_object('ruleId', 'preparation_age', 'label', 'Elapsed holding time', 'status', 'pass', 'detail', 'Prepared 1.1h ago, within the 2.5h baseline window.'),
        jsonb_build_object('ruleId', 'collection_lead_time', 'label', 'Remaining collection window', 'status', 'pass', 'detail', '140 min remaining before collection deadline.'),
        jsonb_build_object('ruleId', 'disclosure_completeness', 'label', 'Handling & packaging disclosure', 'status', 'pass', 'detail', '1 allergen group declared; handling notes complete.')
      )
    ),
    now() - interval '25 minutes', now() - interval '25 minutes'
  ),
  (
    'don-102', 'donor-northgate', 'Chilled millet khichdi & curd portions', 'cooked_meals', 14, 'trays', 120, 55,
    now() - interval '210 minutes', now() + interval '10 minutes', now() + interval '210 minutes', now() + interval '270 minutes',
    'refrigerated_below_5c', array['dairy'], array['vegetarian', 'gluten_free'], 'Block 4 Refectory, Northgate',
    'Blast-chilled within 45 min of cooking; held in walk-in chiller at 3.8 °C. Requires insulated cold totes.',
    'pickup_scheduled',
    jsonb_build_object(
      'id', 'scr-102',
      'evaluatedAt', now() - interval '105 minutes',
      'outcome', 'eligible_for_consideration',
      'summary', 'Eligible for redistribution consideration under configured preliminary screening rules.',
      'disclaimer', 'Simulated preliminary screening under configured threshold rules only. Software screening does not guarantee food safety; qualified human inspection is required prior to collection and distribution.',
      'rules', jsonb_build_array(
        jsonb_build_object('ruleId', 'storage_category_match', 'label', 'Storage & category alignment', 'status', 'pass', 'detail', 'Refrigerated (≤ 5 °C) aligns with cooked meal criteria.'),
        jsonb_build_object('ruleId', 'preparation_age', 'label', 'Elapsed holding time', 'status', 'pass', 'detail', 'Prepared 3.5h ago, within the 18h chilled baseline.'),
        jsonb_build_object('ruleId', 'collection_lead_time', 'label', 'Remaining collection window', 'status', 'pass', 'detail', '270 min remaining before collection deadline.'),
        jsonb_build_object('ruleId', 'disclosure_completeness', 'label', 'Handling & packaging disclosure', 'status', 'pass', 'detail', 'Dairy allergen declared; blast-chill log noted.')
      )
    ),
    now() - interval '105 minutes', now() - interval '40 minutes'
  ),
  (
    'don-103', 'donor-civic', 'Plated vegetable biryani & raita (post-symposium)', 'cooked_meals', 18, 'trays', 110, 110,
    now() - interval '185 minutes', now() + interval '10 minutes', now() + interval '80 minutes', now() + interval '85 minutes',
    'hot_held_above_60c', array['dairy', 'nuts'], array['vegetarian'], 'East Pavilion Kitchen Gate 3',
    'Unserved banquet trays kept in electric holding cabinet. Contains cashews and ghee.',
    'requires_review',
    jsonb_build_object(
      'id', 'scr-103',
      'evaluatedAt', now() - interval '15 minutes',
      'outcome', 'requires_review',
      'summary', 'Flagged for coordinator review before release to NGO feed.',
      'disclaimer', 'Simulated preliminary screening under configured threshold rules only. Software screening does not guarantee food safety; qualified human inspection is required prior to collection and distribution.',
      'rules', jsonb_build_array(
        jsonb_build_object('ruleId', 'storage_category_match', 'label', 'Storage & category alignment', 'status', 'pass', 'detail', 'Hot-held (≥ 60 °C) aligns with cooked meal criteria.'),
        jsonb_build_object('ruleId', 'preparation_age', 'label', 'Elapsed holding time', 'status', 'warn', 'detail', 'Prepared 3.1h ago (between 2.5h and 4.0h). Requires coordinator core-temp check.'),
        jsonb_build_object('ruleId', 'collection_lead_time', 'label', 'Remaining collection window', 'status', 'pass', 'detail', '85 min remaining before collection deadline.'),
        jsonb_build_object('ruleId', 'disclosure_completeness', 'label', 'Handling & packaging disclosure', 'status', 'pass', 'detail', '2 allergen groups (dairy, nuts) declared.')
      )
    ),
    now() - interval '15 minutes', now() - interval '15 minutes'
  ),
  (
    'don-104', 'donor-aurelia', 'Sourdough loaves, multigrain rolls & focaccia', 'bakery_pastry', 16, 'boxes', 80, 80,
    now() - interval '300 minutes', now() + interval '5 minutes', now() + interval '330 minutes', now() + interval '420 minutes',
    'ambient_dry', array['gluten', 'sesame'], array['vegetarian', 'vegan'], '18 Guildhall Lane, Rear Service Door',
    'Packed in breathable kraft bakery crates. No cream or custard fillings.',
    'available',
    jsonb_build_object(
      'id', 'scr-104',
      'evaluatedAt', now() - interval '48 minutes',
      'outcome', 'eligible_for_consideration',
      'summary', 'Eligible for redistribution consideration under configured preliminary screening rules.',
      'disclaimer', 'Simulated preliminary screening under configured threshold rules only. Software screening does not guarantee food safety; qualified human inspection is required prior to collection and distribution.',
      'rules', jsonb_build_array(
        jsonb_build_object('ruleId', 'storage_category_match', 'label', 'Storage & category alignment', 'status', 'pass', 'detail', 'Ambient dry storage aligns with unstuffed bakery items.'),
        jsonb_build_object('ruleId', 'preparation_age', 'label', 'Elapsed holding time', 'status', 'pass', 'detail', 'Baked 5.0h ago, within the 12h baseline window.'),
        jsonb_build_object('ruleId', 'collection_lead_time', 'label', 'Remaining collection window', 'status', 'pass', 'detail', '420 min remaining before collection deadline.'),
        jsonb_build_object('ruleId', 'disclosure_completeness', 'label', 'Handling & packaging disclosure', 'status', 'pass', 'detail', 'Gluten & sesame declared; crate packing confirmed.')
      )
    ),
    now() - interval '48 minutes', now() - interval '48 minutes'
  )
on conflict (id) do nothing;

insert into public.allocations (id, donation_id, ngo_id, allocated_servings, status, reserved_at, notes)
values (
  'alc-201', 'don-102', 'ngo-harborview', 65, 'pickup_scheduled', now() - interval '66 minutes',
  'Dinner service intake for Pier Avenue shelter dining hall.'
)
on conflict (id) do nothing;

insert into public.pickups (id, allocation_id, donation_id, ngo_id, scheduled_for, vehicle_type, courier_name, insulated_containers_count, status)
values (
  'pck-301', 'alc-201', 'don-102', 'ngo-harborview', now() + interval '40 minutes', 'refrigerated_truck', 'Vikram Shetty', 3, 'scheduled'
)
on conflict (id) do nothing;

insert into public.status_events (id, donation_id, allocation_id, from_status, to_status, actor_role, actor_label, note, "timestamp")
values
  ('evt-1', 'don-101', null, null, 'created', 'donor', 'Deccan Culinary Commissary', 'Logged 90 servings of rice, dal & roasted vegetables.', now() - interval '25 minutes'),
  ('evt-2', 'don-101', null, 'screening', 'available', 'screening_rule', 'Preliminary screening engine', 'Marked eligible for consideration; opened to NGO discovery feed.', now() - interval '25 minutes'),
  ('evt-3', 'don-102', 'alc-201', 'available', 'allocated', 'ngo', 'Harborview Shelter Network', 'Reserved 65 of 120 servings (55 servings remain open).', now() - interval '66 minutes'),
  ('evt-4', 'don-102', 'alc-201', 'allocated', 'pickup_scheduled', 'ngo', 'Harborview Shelter Network', 'Scheduled refrigerated box truck with courier Vikram Shetty.', now() - interval '40 minutes')
on conflict (id) do nothing;

insert into public.notifications (id, recipient_role, recipient_org_id, title, detail, donation_id, severity, created_at, read)
values
  ('notif-1', 'donor', 'donor-northgate', 'Pickup scheduled for chilled millet khichdi', 'Harborview Shelter Network dispatched Vikram Shetty for 65 servings.', 'don-102', 'info', now() - interval '40 minutes', false),
  ('notif-2', 'donor', 'donor-civic', 'Listing requires coordinator review', 'Vegetable biryani & raita crossed 2.5h holding threshold and awaits human sign-off.', 'don-103', 'review', now() - interval '15 minutes', false),
  ('notif-3', 'ngo', 'ngo-seva', 'New high-compatibility surplus nearby', '90 servings of steamed rice & dal from Deccan Culinary Commissary.', 'don-101', 'info', now() - interval '25 minutes', false)
on conflict (id) do nothing;
