-- RAILCONNECT Views (MySQL 8.0 & MariaDB compatible)

CREATE OR REPLACE VIEW v_schedule_availability AS
SELECT
  s.id AS schedule_id,
  s.journey_date,
  s.departure_datetime,
  s.arrival_datetime,
  s.schedule_status,
  s.delay_minutes,
  t.id AS train_id,
  t.train_number,
  t.train_name,
  t.train_type,
  t.base_fare_per_km,
  r.id AS route_id,
  r.route_code,
  r.route_name,
  r.total_distance_km,
  c.coach_class,
  SUM(c.total_seats) AS total_seats,
  COUNT(DISTINCT CASE WHEN sa.allocation_status = 'ACTIVE' THEN sa.seat_id END) AS occupied_seats,
  (SUM(c.total_seats) - COUNT(DISTINCT CASE WHEN sa.allocation_status = 'ACTIVE' THEN sa.seat_id END)) AS available_seats
FROM schedules s
INNER JOIN trains t ON t.id = s.train_id
INNER JOIN routes r ON r.id = s.route_id
INNER JOIN coaches c ON c.train_id = t.id
LEFT JOIN seats st ON st.coach_id = c.id AND st.is_active = 1
LEFT JOIN seat_allocations sa ON sa.schedule_id = s.id AND sa.seat_id = st.id AND sa.allocation_status = 'ACTIVE'
GROUP BY
  s.id, s.journey_date, s.departure_datetime, s.arrival_datetime,
  s.schedule_status, s.delay_minutes, t.id, t.train_number, t.train_name,
  t.train_type, t.base_fare_per_km, r.id, r.route_code, r.route_name,
  r.total_distance_km, c.coach_class;

CREATE OR REPLACE VIEW v_booking_summary AS
SELECT
  b.id AS booking_id,
  b.pnr,
  b.user_id,
  u.full_name AS booked_by_name,
  u.email AS booked_by_email,
  b.schedule_id,
  s.journey_date,
  s.departure_datetime,
  t.train_number,
  t.train_name,
  src.station_code AS source_code,
  src.station_name AS source_name,
  dst.station_code AS destination_code,
  dst.station_name AS destination_name,
  b.coach_class,
  b.booking_status,
  b.payment_status,
  b.total_fare,
  COUNT(bp.id) AS passenger_count,
  b.booked_at
FROM bookings b
INNER JOIN users u ON u.id = b.user_id
INNER JOIN schedules s ON s.id = b.schedule_id
INNER JOIN trains t ON t.id = s.train_id
INNER JOIN stations src ON src.id = b.source_station_id
INNER JOIN stations dst ON dst.id = b.destination_station_id
LEFT JOIN booking_passengers bp ON bp.booking_id = b.id
GROUP BY
  b.id, b.pnr, b.user_id, u.full_name, u.email, b.schedule_id, s.journey_date,
  s.departure_datetime, t.train_number, t.train_name, src.station_code, src.station_name,
  dst.station_code, dst.station_name, b.coach_class, b.booking_status, b.payment_status,
  b.total_fare, b.booked_at;

CREATE OR REPLACE VIEW v_revenue_by_train AS
SELECT
  t.id AS train_id,
  t.train_number,
  t.train_name,
  t.train_type,
  COUNT(DISTINCT b.id) AS total_bookings,
  SUM(CASE WHEN b.booking_status = 'CONFIRMED' THEN 1 ELSE 0 END) AS confirmed_bookings,
  SUM(CASE WHEN b.booking_status = 'WAITLISTED' THEN 1 ELSE 0 END) AS waitlisted_bookings,
  SUM(CASE WHEN b.booking_status = 'CANCELLED' THEN 1 ELSE 0 END) AS cancelled_bookings,
  COALESCE(SUM(CASE WHEN b.payment_status = 'PAID' THEN b.total_fare ELSE 0 END), 0) AS gross_revenue,
  COALESCE(SUM(c.refund_amount), 0) AS total_refunds,
  (COALESCE(SUM(CASE WHEN b.payment_status = 'PAID' THEN b.total_fare ELSE 0 END), 0) - COALESCE(SUM(c.refund_amount), 0)) AS net_revenue
FROM trains t
LEFT JOIN schedules s ON s.train_id = t.id
LEFT JOIN bookings b ON b.schedule_id = s.id
LEFT JOIN cancellations c ON c.booking_id = b.id
GROUP BY t.id, t.train_number, t.train_name, t.train_type;

CREATE OR REPLACE VIEW v_waitlist_queue AS
SELECT
  w.id AS waitlist_id,
  w.schedule_id,
  s.journey_date,
  t.train_number,
  t.train_name,
  w.coach_class,
  w.waitlist_position,
  w.status AS waitlist_status,
  b.pnr,
  bp.passenger_name,
  bp.age,
  bp.gender,
  w.created_at,
  w.promoted_at
FROM waitlist w
INNER JOIN schedules s ON s.id = w.schedule_id
INNER JOIN trains t ON t.id = s.train_id
INNER JOIN bookings b ON b.id = w.booking_id
INNER JOIN booking_passengers bp ON bp.id = w.booking_passenger_id;
