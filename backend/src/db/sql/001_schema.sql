-- RAILCONNECT Schema (Compatible with MariaDB 10.6+ and MySQL 8.0+)
-- Idempotent DDL: uses IF NOT EXISTS so existing data is never silently dropped.

SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS roles (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(32) NOT NULL UNIQUE,
  description VARCHAR(255) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS permissions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(64) NOT NULL UNIQUE,
  description VARCHAR(255) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS role_permissions (
  role_id INT NOT NULL,
  permission_id INT NOT NULL,
  PRIMARY KEY (role_id, permission_id),
  CONSTRAINT fk_rp_role FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE,
  CONSTRAINT fk_rp_perm FOREIGN KEY (permission_id) REFERENCES permissions(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  full_name VARCHAR(120) NOT NULL,
  email VARCHAR(160) NOT NULL UNIQUE,
  phone VARCHAR(20) NULL,
  password_hash VARCHAR(255) NOT NULL,
  role_id INT NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  last_login_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_users_role FOREIGN KEY (role_id) REFERENCES roles(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS passengers (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NULL,
  full_name VARCHAR(120) NOT NULL,
  age INT NOT NULL,
  gender ENUM('MALE', 'FEMALE', 'OTHER') NOT NULL,
  email VARCHAR(160) NULL,
  phone VARCHAR(20) NULL,
  id_proof_type ENUM('AADHAAR', 'PAN', 'PASSPORT', 'VOTER_ID', 'DRIVING_LICENSE') NULL,
  id_proof_number VARCHAR(64) NULL,
  address VARCHAR(255) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT chk_passenger_age CHECK (age BETWEEN 1 AND 120),
  CONSTRAINT fk_passengers_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS stations (
  id INT AUTO_INCREMENT PRIMARY KEY,
  station_code VARCHAR(12) NOT NULL UNIQUE,
  station_name VARCHAR(120) NOT NULL,
  city VARCHAR(80) NOT NULL,
  state VARCHAR(80) NOT NULL,
  zone VARCHAR(32) NOT NULL DEFAULT 'NR',
  platforms_count INT NOT NULL DEFAULT 4,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT chk_platforms_count CHECK (platforms_count >= 1)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS trains (
  id INT AUTO_INCREMENT PRIMARY KEY,
  train_number VARCHAR(16) NOT NULL UNIQUE,
  train_name VARCHAR(140) NOT NULL,
  train_type ENUM('EXPRESS', 'SUPERFAST', 'RAJDHANI', 'SHATABDI', 'INTERCITY', 'VANDE_BHARAT') NOT NULL DEFAULT 'SUPERFAST',
  base_fare_per_km DECIMAL(8, 2) NOT NULL DEFAULT 1.50,
  running_days VARCHAR(64) NOT NULL DEFAULT 'MON,TUE,WED,THU,FRI,SAT,SUN',
  status ENUM('ACTIVE', 'MAINTENANCE', 'INACTIVE') NOT NULL DEFAULT 'ACTIVE',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT chk_base_fare CHECK (base_fare_per_km > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS routes (
  id INT AUTO_INCREMENT PRIMARY KEY,
  route_code VARCHAR(32) NOT NULL UNIQUE,
  route_name VARCHAR(160) NOT NULL,
  origin_station_id INT NOT NULL,
  destination_station_id INT NOT NULL,
  total_distance_km DECIMAL(8, 2) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT chk_route_distance CHECK (total_distance_km > 0),
  CONSTRAINT chk_route_endpoints CHECK (origin_station_id <> destination_station_id),
  CONSTRAINT fk_routes_origin FOREIGN KEY (origin_station_id) REFERENCES stations(id),
  CONSTRAINT fk_routes_dest FOREIGN KEY (destination_station_id) REFERENCES stations(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS route_stops (
  id INT AUTO_INCREMENT PRIMARY KEY,
  route_id INT NOT NULL,
  station_id INT NOT NULL,
  stop_order INT NOT NULL,
  arrival_offset_minutes INT NOT NULL DEFAULT 0,
  departure_offset_minutes INT NOT NULL DEFAULT 0,
  distance_from_origin_km DECIMAL(8, 2) NOT NULL DEFAULT 0,
  halt_minutes INT NOT NULL DEFAULT 2,
  platform_number INT NOT NULL DEFAULT 1,
  UNIQUE KEY uq_route_stop_order (route_id, stop_order),
  UNIQUE KEY uq_route_stop_station (route_id, station_id),
  INDEX idx_route_stops_station (station_id, route_id, stop_order),
  CONSTRAINT fk_rs_route FOREIGN KEY (route_id) REFERENCES routes(id) ON DELETE CASCADE,
  CONSTRAINT fk_rs_station FOREIGN KEY (station_id) REFERENCES stations(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS schedules (
  id INT AUTO_INCREMENT PRIMARY KEY,
  train_id INT NOT NULL,
  route_id INT NOT NULL,
  journey_date DATE NOT NULL,
  departure_datetime DATETIME NOT NULL,
  arrival_datetime DATETIME NOT NULL,
  schedule_status ENUM('SCHEDULED', 'DELAYED', 'DEPARTED', 'COMPLETED', 'CANCELLED') NOT NULL DEFAULT 'SCHEDULED',
  delay_minutes INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_train_journey_date (train_id, journey_date),
  INDEX idx_schedules_date (journey_date, schedule_status),
  CONSTRAINT fk_sched_train FOREIGN KEY (train_id) REFERENCES trains(id),
  CONSTRAINT fk_sched_route FOREIGN KEY (route_id) REFERENCES routes(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS coaches (
  id INT AUTO_INCREMENT PRIMARY KEY,
  train_id INT NOT NULL,
  coach_code VARCHAR(12) NOT NULL,
  coach_class ENUM('1A', '2A', '3A', 'SL', 'CC', 'EC') NOT NULL,
  total_seats INT NOT NULL,
  fare_multiplier DECIMAL(5, 2) NOT NULL DEFAULT 1.00,
  position_order INT NOT NULL DEFAULT 1,
  UNIQUE KEY uq_train_coach_code (train_id, coach_code),
  CONSTRAINT chk_coach_seats CHECK (total_seats > 0),
  CONSTRAINT fk_coaches_train FOREIGN KEY (train_id) REFERENCES trains(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS seats (
  id INT AUTO_INCREMENT PRIMARY KEY,
  coach_id INT NOT NULL,
  seat_number INT NOT NULL,
  berth_type ENUM('LOWER', 'MIDDLE', 'UPPER', 'SIDE_LOWER', 'SIDE_UPPER', 'WINDOW', 'AISLE', 'MIDDLE_SEAT') NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  UNIQUE KEY uq_coach_seat_num (coach_id, seat_number),
  CONSTRAINT fk_seats_coach FOREIGN KEY (coach_id) REFERENCES coaches(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS bookings (
  id INT AUTO_INCREMENT PRIMARY KEY,
  pnr VARCHAR(12) NOT NULL UNIQUE,
  user_id INT NOT NULL,
  schedule_id INT NOT NULL,
  source_station_id INT NOT NULL,
  destination_station_id INT NOT NULL,
  coach_class ENUM('1A', '2A', '3A', 'SL', 'CC', 'EC') NOT NULL,
  booking_status ENUM('PENDING', 'CONFIRMED', 'WAITLISTED', 'PARTIAL', 'CANCELLED') NOT NULL DEFAULT 'PENDING',
  payment_status ENUM('PENDING', 'PAID', 'FAILED', 'REFUNDED', 'PARTIAL_REFUND') NOT NULL DEFAULT 'PENDING',
  total_fare DECIMAL(10, 2) NOT NULL,
  booked_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT chk_booking_fare CHECK (total_fare >= 0),
  INDEX idx_bookings_user (user_id, booked_at),
  INDEX idx_bookings_schedule (schedule_id, booking_status),
  CONSTRAINT fk_bookings_user FOREIGN KEY (user_id) REFERENCES users(id),
  CONSTRAINT fk_bookings_schedule FOREIGN KEY (schedule_id) REFERENCES schedules(id),
  CONSTRAINT fk_bookings_src FOREIGN KEY (source_station_id) REFERENCES stations(id),
  CONSTRAINT fk_bookings_dest FOREIGN KEY (destination_station_id) REFERENCES stations(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS booking_passengers (
  id INT AUTO_INCREMENT PRIMARY KEY,
  booking_id INT NOT NULL,
  passenger_id INT NULL,
  passenger_name VARCHAR(120) NOT NULL,
  age INT NOT NULL,
  gender ENUM('MALE', 'FEMALE', 'OTHER') NOT NULL,
  berth_preference VARCHAR(24) NULL,
  passenger_status ENUM('CONFIRMED', 'WAITLISTED', 'CANCELLED') NOT NULL DEFAULT 'CONFIRMED',
  fare_amount DECIMAL(10, 2) NOT NULL,
  waitlist_number INT NULL,
  CONSTRAINT chk_bp_age CHECK (age BETWEEN 1 AND 120),
  CONSTRAINT fk_bp_booking FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE,
  CONSTRAINT fk_bp_passenger FOREIGN KEY (passenger_id) REFERENCES passengers(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS seat_allocations (
  id INT AUTO_INCREMENT PRIMARY KEY,
  schedule_id INT NOT NULL,
  seat_id INT NOT NULL,
  booking_id INT NOT NULL,
  booking_passenger_id INT NOT NULL,
  from_stop_order INT NOT NULL,
  to_stop_order INT NOT NULL,
  allocation_status ENUM('ACTIVE', 'RELEASED') NOT NULL DEFAULT 'ACTIVE',
  allocated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  released_at TIMESTAMP NULL,
  CONSTRAINT chk_stop_span CHECK (to_stop_order > from_stop_order),
  INDEX idx_sa_lookup (schedule_id, seat_id, allocation_status, from_stop_order, to_stop_order),
  CONSTRAINT fk_sa_schedule FOREIGN KEY (schedule_id) REFERENCES schedules(id),
  CONSTRAINT fk_sa_seat FOREIGN KEY (seat_id) REFERENCES seats(id),
  CONSTRAINT fk_sa_booking FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE,
  CONSTRAINT fk_sa_bp FOREIGN KEY (booking_passenger_id) REFERENCES booking_passengers(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS payments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  booking_id INT NOT NULL,
  transaction_ref VARCHAR(64) NOT NULL UNIQUE,
  amount DECIMAL(10, 2) NOT NULL,
  payment_method ENUM('UPI', 'CARD', 'NETBANKING', 'WALLET') NOT NULL DEFAULT 'UPI',
  payment_status ENUM('INITIATED', 'SUCCESS', 'FAILED', 'REFUNDED') NOT NULL DEFAULT 'INITIATED',
  paid_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT chk_payment_amount CHECK (amount >= 0),
  CONSTRAINT fk_payments_booking FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS cancellations (
  id INT AUTO_INCREMENT PRIMARY KEY,
  booking_id INT NOT NULL,
  cancelled_by_user_id INT NOT NULL,
  reason VARCHAR(255) NOT NULL,
  cancellation_charge DECIMAL(10, 2) NOT NULL DEFAULT 0,
  refund_amount DECIMAL(10, 2) NOT NULL DEFAULT 0,
  refund_status ENUM('PENDING', 'PROCESSED') NOT NULL DEFAULT 'PROCESSED',
  cancelled_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_cancel_booking FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE,
  CONSTRAINT fk_cancel_user FOREIGN KEY (cancelled_by_user_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS waitlist (
  id INT AUTO_INCREMENT PRIMARY KEY,
  schedule_id INT NOT NULL,
  booking_id INT NOT NULL,
  booking_passenger_id INT NOT NULL,
  coach_class ENUM('1A', '2A', '3A', 'SL', 'CC', 'EC') NOT NULL,
  waitlist_position INT NOT NULL,
  status ENUM('WAITING', 'PROMOTED', 'CANCELLED') NOT NULL DEFAULT 'WAITING',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  promoted_at TIMESTAMP NULL,
  INDEX idx_waitlist_queue (schedule_id, coach_class, status, waitlist_position),
  CONSTRAINT fk_wl_schedule FOREIGN KEY (schedule_id) REFERENCES schedules(id) ON DELETE CASCADE,
  CONSTRAINT fk_wl_booking FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE,
  CONSTRAINT fk_wl_bp FOREIGN KEY (booking_passenger_id) REFERENCES booking_passengers(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS notifications (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  title VARCHAR(140) NOT NULL,
  message TEXT NOT NULL,
  type ENUM('INFO', 'SUCCESS', 'WARNING', 'ERROR') NOT NULL DEFAULT 'INFO',
  is_read TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_notif_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS audit_logs (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  actor_user_id INT NULL,
  action VARCHAR(64) NOT NULL,
  entity_type VARCHAR(64) NOT NULL,
  entity_id VARCHAR(64) NULL,
  details TEXT NULL,
  ip_address VARCHAR(64) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_audit_created (created_at, entity_type),
  CONSTRAINT fk_audit_actor FOREIGN KEY (actor_user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS query_history (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  sql_text TEXT NOT NULL,
  execution_mode ENUM('READ_ONLY', 'ADMIN', 'SANDBOX') NOT NULL DEFAULT 'READ_ONLY',
  status ENUM('SUCCESS', 'ERROR', 'BLOCKED') NOT NULL,
  execution_time_ms INT NOT NULL DEFAULT 0,
  affected_rows INT NOT NULL DEFAULT 0,
  row_count INT NOT NULL DEFAULT 0,
  error_message TEXT NULL,
  is_saved TINYINT(1) NOT NULL DEFAULT 0,
  query_title VARCHAR(120) NULL,
  executed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_qh_user (user_id, executed_at),
  CONSTRAINT fk_qh_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS schema_migrations (
  id INT AUTO_INCREMENT PRIMARY KEY,
  migration_name VARCHAR(120) NOT NULL UNIQUE,
  applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
