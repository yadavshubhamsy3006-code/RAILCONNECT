-- RAILCONNECT Triggers (MySQL 8.0 & MariaDB compatible)

DROP TRIGGER IF EXISTS trg_trains_after_insert;
DROP TRIGGER IF EXISTS trg_trains_after_update;
DROP TRIGGER IF EXISTS trg_bookings_after_insert;
DROP TRIGGER IF EXISTS trg_bookings_after_update;
DROP TRIGGER IF EXISTS trg_cancellations_after_insert;
DROP TRIGGER IF EXISTS trg_seat_allocations_before_insert;

DELIMITER //

CREATE TRIGGER trg_trains_after_insert
AFTER INSERT ON trains
FOR EACH ROW
BEGIN
  INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, details)
  VALUES (NULL, 'TRAIN_CREATED', 'trains', CAST(NEW.id AS CHAR), CONCAT('Train ', NEW.train_number, ' (', NEW.train_name, ') added'));
END //

CREATE TRIGGER trg_trains_after_update
AFTER UPDATE ON trains
FOR EACH ROW
BEGIN
  INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, details)
  VALUES (NULL, 'TRAIN_UPDATED', 'trains', CAST(NEW.id AS CHAR), CONCAT('Train ', NEW.train_number, ' status=', NEW.status));
END //

CREATE TRIGGER trg_bookings_after_insert
AFTER INSERT ON bookings
FOR EACH ROW
BEGIN
  INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, details)
  VALUES (NEW.user_id, 'BOOKING_CREATED', 'bookings', CAST(NEW.id AS CHAR), CONCAT('PNR ', NEW.pnr, ' status=', NEW.booking_status, ' fare=', NEW.total_fare));
END //

CREATE TRIGGER trg_bookings_after_update
AFTER UPDATE ON bookings
FOR EACH ROW
BEGIN
  IF OLD.booking_status <> NEW.booking_status OR OLD.payment_status <> NEW.payment_status THEN
    INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, details)
    VALUES (
      NEW.user_id,
      'BOOKING_STATUS_CHANGED',
      'bookings',
      CAST(NEW.id AS CHAR),
      CONCAT('PNR ', NEW.pnr, ': ', OLD.booking_status, '->', NEW.booking_status, ', pay: ', OLD.payment_status, '->', NEW.payment_status)
    );
  END IF;
END //

CREATE TRIGGER trg_cancellations_after_insert
AFTER INSERT ON cancellations
FOR EACH ROW
BEGIN
  INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, details)
  VALUES (NEW.cancelled_by_user_id, 'BOOKING_CANCELLED', 'cancellations', CAST(NEW.booking_id AS CHAR), CONCAT('Refund=', NEW.refund_amount, ' Charge=', NEW.cancellation_charge));
END //

CREATE TRIGGER trg_seat_allocations_before_insert
BEFORE INSERT ON seat_allocations
FOR EACH ROW
BEGIN
  DECLARE v_sched_train INT;
  DECLARE v_seat_train INT;

  SELECT train_id INTO v_sched_train FROM schedules WHERE id = NEW.schedule_id;
  SELECT c.train_id INTO v_seat_train
  FROM seats s
  INNER JOIN coaches c ON c.id = s.coach_id
  WHERE s.id = NEW.seat_id;

  IF v_sched_train IS NULL OR v_seat_train IS NULL OR v_sched_train <> v_seat_train THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Seat allocation train mismatch: seat does not belong to scheduled train';
  END IF;
END //

DELIMITER ;
