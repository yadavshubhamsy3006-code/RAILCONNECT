-- RAILCONNECT Stored Procedures (MySQL 8.0 & MariaDB compatible)

DROP PROCEDURE IF EXISTS sp_get_segment_availability;
DROP PROCEDURE IF EXISTS sp_get_dashboard_metrics;

DELIMITER //

CREATE PROCEDURE sp_get_segment_availability(
  IN p_schedule_id INT,
  IN p_from_order INT,
  IN p_to_order INT
)
BEGIN
  SELECT
    c.coach_class,
    COUNT(st.id) AS total_seats,
    SUM(
      CASE WHEN EXISTS (
        SELECT 1
        FROM seat_allocations sa
        WHERE sa.schedule_id = p_schedule_id
          AND sa.seat_id = st.id
          AND sa.allocation_status = 'ACTIVE'
          AND NOT (sa.to_stop_order <= p_from_order OR sa.from_stop_order >= p_to_order)
      ) THEN 1 ELSE 0 END
    ) AS occupied_seats,
    (
      COUNT(st.id) - SUM(
        CASE WHEN EXISTS (
          SELECT 1
          FROM seat_allocations sa
          WHERE sa.schedule_id = p_schedule_id
            AND sa.seat_id = st.id
            AND sa.allocation_status = 'ACTIVE'
            AND NOT (sa.to_stop_order <= p_from_order OR sa.from_stop_order >= p_to_order)
        ) THEN 1 ELSE 0 END
      )
    ) AS available_seats,
    ROUND(MAX(c.fare_multiplier), 2) AS fare_multiplier
  FROM schedules sc
  INNER JOIN coaches c ON c.train_id = sc.train_id
  INNER JOIN seats st ON st.coach_id = c.id AND st.is_active = 1
  WHERE sc.id = p_schedule_id
  GROUP BY c.coach_class
  ORDER BY FIELD(c.coach_class, '1A', 'EC', '2A', '3A', 'CC', 'SL');
END //

CREATE PROCEDURE sp_get_dashboard_metrics()
BEGIN
  SELECT
    (SELECT COUNT(*) FROM trains WHERE status = 'ACTIVE') AS active_trains,
    (SELECT COUNT(*) FROM trains) AS total_trains,
    (SELECT COUNT(*) FROM stations WHERE is_active = 1) AS total_stations,
    (SELECT COUNT(*) FROM passengers) AS total_passengers,
    (SELECT COUNT(*) FROM bookings) AS total_bookings,
    (SELECT COUNT(*) FROM bookings WHERE booking_status = 'CONFIRMED') AS confirmed_bookings,
    (SELECT COUNT(*) FROM bookings WHERE booking_status = 'WAITLISTED') AS waitlisted_bookings,
    (SELECT COUNT(*) FROM bookings WHERE booking_status = 'CANCELLED') AS cancelled_bookings,
    (SELECT COALESCE(SUM(amount), 0) FROM payments WHERE payment_status = 'SUCCESS') AS gross_revenue,
    (SELECT COALESCE(SUM(refund_amount), 0) FROM cancellations) AS total_refunds,
    (SELECT COUNT(*) FROM seats WHERE is_active = 1) AS total_fleet_seats,
    (SELECT COUNT(*) FROM waitlist WHERE status = 'WAITING') AS active_waitlist_count;
END //

DELIMITER ;
