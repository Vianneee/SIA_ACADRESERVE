-- ACAD Reserve database (MySQL 8, InnoDB, utf8mb4)
-- Based on the defended FDB proposal (17 tables), with the changes below.
--
-- Changes from the defended FDB (tell your professors if they ask):
--   1. roles: Coordinator is merged into Administrator (one admin role).
--   2. reservations.schedule_id (NULL for a hand-made booking): links the
--      day's copy of a scheduled class, so its check-in and expiry are tracked.
--   3. settings (table 18): the admin-changeable rules (most reservations at once,
--      longest reservation, check-in minutes, slot size, opening hours).
--   4. rooms: room_label (unique, because room numbers repeat) and restricted (college is only a label unless 1).
--   5. The 15-minute expiry and completion now run in the Node backend (backend/src/jobs.js) every minute,
--      so the MySQL events were removed.
--
-- Import with phpMyAdmin (Import tab) or:  mysql -u root < schema.sql
-- then import seed.sql.

CREATE DATABASE IF NOT EXISTS acad_reserve CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE acad_reserve;

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

DROP TABLE IF EXISTS notifications, reservations, class_cancellations,
  class_schedules, rooms,
  semesters, subjects, users, sections, courses, colleges, roles, settings;

SET FOREIGN_KEY_CHECKS = 1;

-- 1 -----------------------------------------------------------
CREATE TABLE roles (
  role_id    INT AUTO_INCREMENT PRIMARY KEY,
  role_name  VARCHAR(30) NOT NULL UNIQUE          -- Professor, Student, Administrator
) ENGINE=InnoDB;

-- 2 -----------------------------------------------------------
CREATE TABLE colleges (
  college_id    INT AUTO_INCREMENT PRIMARY KEY,
  college_code  VARCHAR(10)  NOT NULL UNIQUE,
  college_name  VARCHAR(100) NOT NULL
) ENGINE=InnoDB;

-- 3 -----------------------------------------------------------
CREATE TABLE courses (
  course_id    INT AUTO_INCREMENT PRIMARY KEY,
  college_id   INT NOT NULL,
  course_code  VARCHAR(10)  NOT NULL UNIQUE,
  course_name  VARCHAR(100) NOT NULL,
  FOREIGN KEY (college_id) REFERENCES colleges (college_id)
) ENGINE=InnoDB;

-- 4 -----------------------------------------------------------
CREATE TABLE sections (
  section_id    INT AUTO_INCREMENT PRIMARY KEY,
  course_id     INT NOT NULL,
  year_level    TINYINT NOT NULL,
  section_name  VARCHAR(10) NOT NULL,
  UNIQUE KEY uq_section (course_id, year_level, section_name),
  CHECK (year_level BETWEEN 1 AND 4),
  FOREIGN KEY (course_id) REFERENCES courses (course_id)
) ENGINE=InnoDB;

-- 5 -----------------------------------------------------------
CREATE TABLE users (
  user_id        INT AUTO_INCREMENT PRIMARY KEY,
  role_id        INT NOT NULL,
  college_id     INT NULL,                         -- optional (an admin may work for one college)
  section_id     INT NULL,                         -- students only
  full_name      VARCHAR(100) NOT NULL,
  email          VARCHAR(100) NOT NULL UNIQUE,
  contact_no     VARCHAR(15)  NULL,
  is_active      TINYINT(1)   NOT NULL DEFAULT 1,
  created_at     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  password_hash  VARCHAR(255) NULL,                -- bcrypt hash (Node), never plain text
  is_verified    TINYINT(1)   NOT NULL DEFAULT 0,
  pin_hash       VARCHAR(255) NULL,                -- hashed 6-digit PIN (registration or password reset), emptied once used
  pin_purpose    VARCHAR(20)  NULL,                -- registration or password_reset
  pin_expires_at DATETIME     NULL,
  FOREIGN KEY (role_id)    REFERENCES roles (role_id),
  FOREIGN KEY (college_id) REFERENCES colleges (college_id),
  FOREIGN KEY (section_id) REFERENCES sections (section_id)
) ENGINE=InnoDB;

-- 6 -----------------------------------------------------------
CREATE TABLE subjects (
  subject_id    INT AUTO_INCREMENT PRIMARY KEY,
  college_id    INT NULL,
  subject_code  VARCHAR(15)  NOT NULL UNIQUE,
  subject_name  VARCHAR(100) NOT NULL,
  FOREIGN KEY (college_id) REFERENCES colleges (college_id)
) ENGINE=InnoDB;

-- 7 -----------------------------------------------------------
CREATE TABLE semesters (
  semester_id  INT AUTO_INCREMENT PRIMARY KEY,
  school_year  VARCHAR(9)  NOT NULL,
  term         VARCHAR(20) NOT NULL,
  start_date   DATE NOT NULL,
  end_date     DATE NOT NULL,
  CHECK (end_date > start_date)
) ENGINE=InnoDB;

-- 8 -----------------------------------------------------------
CREATE TABLE rooms (
  room_id      INT AUTO_INCREMENT PRIMARY KEY,
  college_id   INT NULL,                           -- the room's college (a label, or the restriction when restricted = 1)
  room_number  VARCHAR(10)  NOT NULL,              -- not unique: floor 2 has two rooms numbered 211, for example
  room_label   VARCHAR(20)  NOT NULL UNIQUE,       -- shown to users: "205", or "CM 211" / "CAC 211" when the number repeats
  restricted   TINYINT(1)   NOT NULL DEFAULT 0,    -- 1 = only courses of college_id may book it
  qr_link      VARCHAR(255) NOT NULL UNIQUE,
  floor_no     TINYINT  NOT NULL,
  capacity     SMALLINT NOT NULL DEFAULT 40,
  room_type    VARCHAR(30) NOT NULL DEFAULT 'Lecture',
  equipment    VARCHAR(255) NULL,                  -- special rooms only, for example "Oscilloscopes, soldering stations"
  is_active    TINYINT(1) NOT NULL DEFAULT 1,
  CHECK (floor_no BETWEEN 1 AND 3),
  FOREIGN KEY (college_id) REFERENCES colleges (college_id)
) ENGINE=InnoDB;

-- 9 -----------------------------------------------------------
CREATE TABLE class_schedules (
  schedule_id    INT AUTO_INCREMENT PRIMARY KEY,
  semester_id    INT NOT NULL,
  subject_id     INT NOT NULL,
  section_id     INT NOT NULL,
  professor_id   INT NOT NULL,
  room_id        INT NOT NULL,
  entered_by     INT NOT NULL,                     -- the admin who entered the class
  day_of_week    VARCHAR(9) NOT NULL,              -- Monday ... Sunday
  time_start     TIME NOT NULL,
  time_end       TIME NOT NULL,
  entry_method   VARCHAR(10) NOT NULL DEFAULT 'file',   -- file or manual
  CHECK (time_end > time_start),
  KEY idx_sched_room_day (room_id, day_of_week, time_start),
  FOREIGN KEY (semester_id)  REFERENCES semesters (semester_id),
  FOREIGN KEY (subject_id)   REFERENCES subjects (subject_id),
  FOREIGN KEY (section_id)   REFERENCES sections (section_id),
  FOREIGN KEY (professor_id) REFERENCES users (user_id),
  FOREIGN KEY (room_id)      REFERENCES rooms (room_id),
  FOREIGN KEY (entered_by)   REFERENCES users (user_id)
) ENGINE=InnoDB;

-- 10 ----------------------------------------------------------
CREATE TABLE class_cancellations (
  cancellation_id  INT AUTO_INCREMENT PRIMARY KEY,
  schedule_id      INT NOT NULL,
  cancelled_by     INT NOT NULL,                   -- the admin or the professor
  cancel_date      DATE NOT NULL,
  reason           VARCHAR(200) NULL,
  cancelled_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_cancel (schedule_id, cancel_date),
  FOREIGN KEY (schedule_id)  REFERENCES class_schedules (schedule_id) ON DELETE CASCADE,
  FOREIGN KEY (cancelled_by) REFERENCES users (user_id)
) ENGINE=InnoDB;

-- 11 ----------------------------------------------------------
CREATE TABLE reservations (
  reservation_id    INT AUTO_INCREMENT PRIMARY KEY,
  room_id           INT NOT NULL,
  professor_id      INT NOT NULL,
  subject_id        INT NOT NULL,
  section_id        INT NOT NULL,
  schedule_id       INT NULL,                      -- set for the day's copy of a scheduled class
  reservation_date  DATE NOT NULL,
  time_in           TIME NOT NULL,
  time_out          TIME NOT NULL,                 -- fixed when booked; it is never extended
  status            VARCHAR(15) NOT NULL DEFAULT 'reserved',  -- reserved, in_use, completed, expired, cancelled
  created_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  released_at       DATETIME NULL,                 -- expired, cancelled, or ended early
  checked_in_at     DATETIME NULL,
  CHECK (time_out > time_in),
  CHECK (status IN ('reserved','in_use','completed','expired','cancelled')),
  UNIQUE KEY uq_schedule_day (schedule_id, reservation_date),
  KEY idx_room_day (room_id, reservation_date, time_in, time_out),
  KEY idx_prof_status (professor_id, status),
  FOREIGN KEY (room_id)      REFERENCES rooms (room_id),
  FOREIGN KEY (professor_id) REFERENCES users (user_id),
  FOREIGN KEY (subject_id)   REFERENCES subjects (subject_id),
  FOREIGN KEY (section_id)   REFERENCES sections (section_id),
  FOREIGN KEY (schedule_id)  REFERENCES class_schedules (schedule_id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- 12 ----------------------------------------------------------
CREATE TABLE notifications (
  notification_id  INT AUTO_INCREMENT PRIMARY KEY,
  user_id          INT NOT NULL,
  reservation_id   INT NULL,
  cancellation_id  INT NULL,
  notif_type       VARCHAR(30) NOT NULL,           -- PIN, Booking Confirmed, Class Cancelled, Reservation Expired
  message          VARCHAR(255) NOT NULL,
  channel          VARCHAR(10)  NOT NULL DEFAULT 'Email',   -- Email or SMS
  delivery_status  VARCHAR(15)  NOT NULL DEFAULT 'Queued',  -- Queued, Sent, Failed
  created_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  is_read          TINYINT(1) NOT NULL DEFAULT 0,
  KEY idx_notif_user (user_id, is_read),
  FOREIGN KEY (user_id)         REFERENCES users (user_id) ON DELETE CASCADE,
  FOREIGN KEY (reservation_id)  REFERENCES reservations (reservation_id) ON DELETE SET NULL,
  FOREIGN KEY (cancellation_id) REFERENCES class_cancellations (cancellation_id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- 18 (new) ------------------------------------------------------
CREATE TABLE settings (
  setting_key    VARCHAR(40) PRIMARY KEY,
  setting_value  VARCHAR(100) NOT NULL
) ENGINE=InnoDB;
