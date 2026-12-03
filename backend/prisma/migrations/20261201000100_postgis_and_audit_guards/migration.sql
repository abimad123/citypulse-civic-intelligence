-- PostGIS + database-level guards that Prisma's schema language cannot express.
-- Prisma does not model expression indexes, CHECK constraints or triggers, so this
-- migration is maintained by hand. See docs/database-design.md.

-- Enable PostGIS (requires the extension to be installed on the server;
-- the postgis/postgis Docker image and Supabase both provide it).
CREATE EXTENSION IF NOT EXISTS postgis;

-- Coordinate validity (WGS84).
ALTER TABLE "Complaint"
  ADD CONSTRAINT "Complaint_latitude_range_chk" CHECK ("latitude" BETWEEN -90 AND 90),
  ADD CONSTRAINT "Complaint_longitude_range_chk" CHECK ("longitude" BETWEEN -180 AND 180);

-- Spatial index used by distance (ST_DWithin) and clustering queries.
-- Queries MUST use exactly this expression to benefit from the index.
CREATE INDEX "Complaint_location_gist_idx"
  ON "Complaint"
  USING GIST ((ST_SetSRID(ST_MakePoint("longitude", "latitude"), 4326)::geography));

CREATE INDEX "Municipality_service_area_gist_idx"
  ON "Municipality"
  USING GIST ((ST_SetSRID(ST_MakePoint("centerLongitude", "centerLatitude"), 4326)::geography));

-- Append-only audit trail: block UPDATE and DELETE on ComplaintEvent rows.
-- (A database superuser can still bypass this; it is an application-level
-- integrity guard, not a cryptographic immutability guarantee.)
CREATE OR REPLACE FUNCTION complaint_event_append_only() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'ComplaintEvent rows are append-only (% blocked)', TG_OP;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER complaint_event_append_only
  BEFORE UPDATE OR DELETE ON "ComplaintEvent"
  FOR EACH ROW EXECUTE FUNCTION complaint_event_append_only();
