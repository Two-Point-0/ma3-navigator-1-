# How to add flights (plain language)

The Fly page reads one table in Supabase called **flight_routes**. Every row is one flight on one day.

## A. Fill it with lots of demo flights at once (for presentation)
1. Supabase → **SQL Editor** → **New query**.
2. Open `demo_flights.sql`, copy everything, paste, press **Run**. Then do the same with `demo_flights_more.sql`.
3. You now have 44 airports (including Wilson, Diani, Nanyuki, Lodwar, Maasai Mara and many international cities) and about 8,500 flights for the next 45 days.
4. To remove the demo flights later, run: `delete from public.flight_routes where id like 'demo-%';`

## B. Add one flight by hand
1. Supabase → **Table Editor** → **flight_routes** → **Insert** → **Insert row**.
2. Fill: `id` (any unique text, e.g. KQ100-2026-12-20), `service_type` (domestic or international), `airline`, `flight_number`, `origin_code`/`origin_name`, `destination_code`/`destination_name`, `departure_at`, `arrival_at`, `fare_kes`, `source_url`, `source_updated_at`.
3. `geometry` is the line drawn on the map. Paste this and change the numbers (longitude first, then latitude):
   `{"type":"LineString","coordinates":[[36.9278,-1.3192],[39.5942,-4.0348]]}`
4. Optional: `booking_url` = the airline page the Book button opens.

## C. Add many flights from a spreadsheet
1. Open `supabase/import_templates/flight_routes.csv` in Excel/Sheets, add one row per flight, save as CSV.
2. Supabase → Table Editor → **flight_routes** → **Insert** → **Import data from CSV**.

## D. A brand-new airport
The search lists come from `src/data/airports.ts`. Add one line there (code, name, country, domestic true/false), then add flights for it using A, B or C.

## Real prices later
When you connect a real flight-data provider, it only needs to write rows into this same table. The app does not change.
