-- ACAD Reserve starting data. Import after schema.sql.
USE acad_reserve;

INSERT INTO roles (role_name) VALUES ('Professor'), ('Student'), ('Administrator');

INSERT INTO colleges (college_code, college_name) VALUES
  ('CE', 'College of Engineering'),
  ('CS', 'College of Science'),
  ('CBA', 'College of Business Administration'),
  ('COED', 'College of Education'),
  ('CAFNR', 'College of Agriculture, Fisheries and Natural Resources'),
  ('CNAHS', 'College of Nursing and Allied Health Sciences'),
  ('CM', 'College of Medicine'),
  ('CAC', 'College of Arts and Communication'),
  ('CCJ', 'College of Criminal Justice'),
  ('CL', 'College of Law'),
  ('CVM', 'College of Veterinary Medicine');
-- The 11 colleges of the university. Check the course links below against the university's list.

INSERT INTO courses (college_id, course_code, course_name) VALUES
  ((SELECT college_id FROM colleges WHERE college_code = 'CS'), 'BSIT', 'BS Information Technology'),
  ((SELECT college_id FROM colleges WHERE college_code = 'CS'), 'BSCS', 'BS Computer Science'),
  ((SELECT college_id FROM colleges WHERE college_code = 'CS'), 'BSCh', 'BS Chemistry'),
  ((SELECT college_id FROM colleges WHERE college_code = 'CNAHS'), 'BSN', 'BS Nursing'),
  ((SELECT college_id FROM colleges WHERE college_code = 'COED'), 'BSED', 'BS Education'),
  ((SELECT college_id FROM colleges WHERE college_code = 'CBA'), 'BSA', 'BS Accountancy'),
  ((SELECT college_id FROM colleges WHERE college_code = 'CBA'), 'BSBA', 'BS Business Administration'),
  ((SELECT college_id FROM colleges WHERE college_code = 'CE'), 'BSEE', 'BS Electrical Engineering'),
  ((SELECT college_id FROM colleges WHERE college_code = 'CAFNR'), 'BSABM', 'BS Agribusiness'),
  ((SELECT college_id FROM colleges WHERE college_code = 'CAFNR'), 'BSAED', 'BS Agricultural Education'),
  ((SELECT college_id FROM colleges WHERE college_code = 'CAFNR'), 'BSAgri', 'BS Agriculture'),
  ((SELECT college_id FROM colleges WHERE college_code = 'CAFNR'), 'BSFi', 'BS Fisheries'),
  ((SELECT college_id FROM colleges WHERE college_code = 'CAFNR'), 'BSF', 'BS Forestry'),
  ((SELECT college_id FROM colleges WHERE college_code = 'CAC'), 'BAELS', 'BA English Language Studies'),
  ((SELECT college_id FROM colleges WHERE college_code = 'CAC'), 'ABLit', 'AB Literature'),
  ((SELECT college_id FROM colleges WHERE college_code = 'CAC'), 'ABPolSci', 'AB Political Science'),
  ((SELECT college_id FROM colleges WHERE college_code = 'CAC'), 'ABPA', 'AB Public Administration'),
  ((SELECT college_id FROM colleges WHERE college_code = 'CAC'), 'ABSoc', 'AB Sociology'),
  ((SELECT college_id FROM colleges WHERE college_code = 'CAC'), 'BSCD', 'BS Community Development'),
  ((SELECT college_id FROM colleges WHERE college_code = 'CAC'), 'BSDevCom', 'BS Development Communication'),
  ((SELECT college_id FROM colleges WHERE college_code = 'CBA'), 'BSEntrep', 'BS Entrepreneurship'),
  ((SELECT college_id FROM colleges WHERE college_code = 'CBA'), 'BSHM', 'BS Hospitality Management'),
  ((SELECT college_id FROM colleges WHERE college_code = 'CBA'), 'BSBAEcon', 'BSBA Economics'),
  ((SELECT college_id FROM colleges WHERE college_code = 'CBA'), 'BSBACoop', 'BSBA Cooperatives'),
  ((SELECT college_id FROM colleges WHERE college_code = 'CBA'), 'BSBAHRM', 'BSBA Human Resource Management'),
  ((SELECT college_id FROM colleges WHERE college_code = 'CBA'), 'BSBAMktg', 'BSBA Marketing'),
  ((SELECT college_id FROM colleges WHERE college_code = 'CCJ'), 'BSCrim', 'BS Criminology'),
  ((SELECT college_id FROM colleges WHERE college_code = 'COED'), 'BEED', 'BS Elementary Education'),
  ((SELECT college_id FROM colleges WHERE college_code = 'COED'), 'BSPEd', 'BS Physical Education'),
  ((SELECT college_id FROM colleges WHERE college_code = 'COED'), 'BTLED', 'BS Technology and Livelihood Education'),
  ((SELECT college_id FROM colleges WHERE college_code = 'COED'), 'BSEdEng', 'BSEd English'),
  ((SELECT college_id FROM colleges WHERE college_code = 'COED'), 'BSEdFil', 'BSEd Filipino'),
  ((SELECT college_id FROM colleges WHERE college_code = 'COED'), 'BSEdMath', 'BSEd Mathematics'),
  ((SELECT college_id FROM colleges WHERE college_code = 'COED'), 'BSEdSci', 'BSEd Science'),
  ((SELECT college_id FROM colleges WHERE college_code = 'COED'), 'BSEdSS', 'BSEd Social Studies'),
  ((SELECT college_id FROM colleges WHERE college_code = 'COED'), 'BSEdVE', 'BSEd Values Education'),
  ((SELECT college_id FROM colleges WHERE college_code = 'CE'), 'BSABE', 'BS Agricultural and Biosystems Engineering'),
  ((SELECT college_id FROM colleges WHERE college_code = 'CE'), 'BSCE', 'BS Civil Engineering'),
  ((SELECT college_id FROM colleges WHERE college_code = 'CE'), 'BSME', 'BS Mechanical Engineering'),
  ((SELECT college_id FROM colleges WHERE college_code = 'CE'), 'BSETAuto', 'BS Engineering Technology (Automotive)'),
  ((SELECT college_id FROM colleges WHERE college_code = 'CE'), 'BSETElec', 'BS Engineering Technology (Electrical)'),
  ((SELECT college_id FROM colleges WHERE college_code = 'CL'), 'JD', 'Juris Doctor'),
  ((SELECT college_id FROM colleges WHERE college_code = 'CM'), 'MD', 'Doctor of Medicine'),
  ((SELECT college_id FROM colleges WHERE college_code = 'CNAHS'), 'BSRT', 'BS Radiologic Technology'),
  ((SELECT college_id FROM colleges WHERE college_code = 'CS'), 'BSBio', 'BS Biology'),
  ((SELECT college_id FROM colleges WHERE college_code = 'CS'), 'BSES', 'BS Environmental Studies'),
  ((SELECT college_id FROM colleges WHERE college_code = 'CS'), 'BSMarBio', 'BS Marine Biology'),
  ((SELECT college_id FROM colleges WHERE college_code = 'CS'), 'BSMath', 'BS Mathematics'),
  ((SELECT college_id FROM colleges WHERE college_code = 'CVM'), 'DVM', 'Doctor of Veterinary Medicine'),
  ((SELECT college_id FROM colleges WHERE college_code = 'CVM'), 'BSMeatTech', 'BS Meat Technology');

-- The 64 classrooms the system manages: floor 1 = 18, floor 2 = 22, floor 3 = 24. (The Dean's Office and Faculty Room on floor 2 are not reservable, so they are not rooms.)
-- qr_link is what each door QR code opens (the site address is added in front when printing).
INSERT INTO rooms (room_number, room_label, qr_link, floor_no, college_id, restricted) VALUES
  ('101', '101', '?room=101', 1, (SELECT college_id FROM colleges WHERE college_code = 'CE'), 1),
  ('102', '102', '?room=102', 1, (SELECT college_id FROM colleges WHERE college_code = 'CE'), 1),
  ('103', '103', '?room=103', 1, (SELECT college_id FROM colleges WHERE college_code = 'CE'), 1),
  ('104', '104', '?room=104', 1, (SELECT college_id FROM colleges WHERE college_code = 'CE'), 1),
  ('105', '105', '?room=105', 1, (SELECT college_id FROM colleges WHERE college_code = 'CVM'), 0),
  ('106', '106', '?room=106', 1, (SELECT college_id FROM colleges WHERE college_code = 'CVM'), 0),
  ('107', '107', '?room=107', 1, (SELECT college_id FROM colleges WHERE college_code = 'CVM'), 0),
  ('108', '108', '?room=108', 1, (SELECT college_id FROM colleges WHERE college_code = 'CVM'), 0),
  ('109', '109', '?room=109', 1, (SELECT college_id FROM colleges WHERE college_code = 'CS'), 0),
  ('110', '110', '?room=110', 1, (SELECT college_id FROM colleges WHERE college_code = 'CS'), 0),
  ('111', '111', '?room=111', 1, (SELECT college_id FROM colleges WHERE college_code = 'CS'), 0),
  ('112', '112', '?room=112', 1, (SELECT college_id FROM colleges WHERE college_code = 'CS'), 0),
  ('113', '113', '?room=113', 1, (SELECT college_id FROM colleges WHERE college_code = 'CS'), 0),
  ('114', '114', '?room=114', 1, (SELECT college_id FROM colleges WHERE college_code = 'CS'), 0),
  ('115', '115', '?room=115', 1, (SELECT college_id FROM colleges WHERE college_code = 'CS'), 0),
  ('116', '116', '?room=116', 1, (SELECT college_id FROM colleges WHERE college_code = 'CS'), 0),
  ('117', '117', '?room=117', 1, (SELECT college_id FROM colleges WHERE college_code = 'CBA'), 0),
  ('118', '118', '?room=118', 1, (SELECT college_id FROM colleges WHERE college_code = 'CBA'), 0),
  ('201', '201', '?room=201', 2, (SELECT college_id FROM colleges WHERE college_code = 'CAFNR'), 0),
  ('202', '202', '?room=202', 2, (SELECT college_id FROM colleges WHERE college_code = 'CAFNR'), 0),
  ('203', '203', '?room=203', 2, (SELECT college_id FROM colleges WHERE college_code = 'CAFNR'), 0),
  ('204', '204', '?room=204', 2, (SELECT college_id FROM colleges WHERE college_code = 'CAFNR'), 0),
  ('205', '205', '?room=205', 2, (SELECT college_id FROM colleges WHERE college_code = 'CAFNR'), 0),
  ('206', '206', '?room=206', 2, (SELECT college_id FROM colleges WHERE college_code = 'CBA'), 0),
  ('207', '207', '?room=207', 2, (SELECT college_id FROM colleges WHERE college_code = 'CNAHS'), 0),
  ('208', '208', '?room=208', 2, (SELECT college_id FROM colleges WHERE college_code = 'CNAHS'), 0),
  ('209', '209', '?room=209', 2, (SELECT college_id FROM colleges WHERE college_code = 'CNAHS'), 0),
  ('210', 'CM 210', '?room=cm-210', 2, (SELECT college_id FROM colleges WHERE college_code = 'CM'), 1),
  ('213', 'CM 213', '?room=cm-213', 2, (SELECT college_id FROM colleges WHERE college_code = 'CM'), 1),
  ('214', 'CM 214', '?room=cm-214', 2, (SELECT college_id FROM colleges WHERE college_code = 'CM'), 1),
  ('215', '215', '?room=215', 2, (SELECT college_id FROM colleges WHERE college_code = 'CM'), 1),
  ('216', '216', '?room=216', 2, (SELECT college_id FROM colleges WHERE college_code = 'CM'), 1),
  ('217', '217', '?room=217', 2, (SELECT college_id FROM colleges WHERE college_code = 'CM'), 1),
  ('218', '218', '?room=218', 2, (SELECT college_id FROM colleges WHERE college_code = 'CM'), 1),
  ('219', '219', '?room=219', 2, (SELECT college_id FROM colleges WHERE college_code = 'CM'), 1),
  ('210', 'CNAHS 210', '?room=cnahs-210', 2, (SELECT college_id FROM colleges WHERE college_code = 'CNAHS'), 0),
  ('211', 'CAC 211', '?room=cac-211', 2, (SELECT college_id FROM colleges WHERE college_code = 'CAC'), 0),
  ('212', 'CAC 212', '?room=cac-212', 2, (SELECT college_id FROM colleges WHERE college_code = 'CAC'), 0),
  ('213', 'CAC 213', '?room=cac-213', 2, (SELECT college_id FROM colleges WHERE college_code = 'CAC'), 0),
  ('214', 'CAC 214', '?room=cac-214', 2, (SELECT college_id FROM colleges WHERE college_code = 'CAC'), 0),
  ('301', '301', '?room=301', 3, (SELECT college_id FROM colleges WHERE college_code = 'CAC'), 0),
  ('302', '302', '?room=302', 3, (SELECT college_id FROM colleges WHERE college_code = 'CAC'), 0),
  ('303', '303', '?room=303', 3, (SELECT college_id FROM colleges WHERE college_code = 'CAC'), 0),
  ('304', '304', '?room=304', 3, (SELECT college_id FROM colleges WHERE college_code = 'CS'), 0),
  ('305', '305', '?room=305', 3, NULL, 0),
  ('306', '306', '?room=306', 3, (SELECT college_id FROM colleges WHERE college_code = 'CAFNR'), 0),
  ('307', '307', '?room=307', 3, (SELECT college_id FROM colleges WHERE college_code = 'CAFNR'), 0),
  ('308', '308', '?room=308', 3, (SELECT college_id FROM colleges WHERE college_code = 'CAFNR'), 0),
  ('309', '309', '?room=309', 3, (SELECT college_id FROM colleges WHERE college_code = 'CAFNR'), 0),
  ('310', '310', '?room=310', 3, (SELECT college_id FROM colleges WHERE college_code = 'CAFNR'), 0),
  ('311', '311', '?room=311', 3, (SELECT college_id FROM colleges WHERE college_code = 'CCJ'), 0),
  ('312', '312', '?room=312', 3, NULL, 0),
  ('313', '313', '?room=313', 3, NULL, 0),
  ('314', '314', '?room=314', 3, NULL, 0),
  ('315', '315', '?room=315', 3, NULL, 0),
  ('316', '316', '?room=316', 3, (SELECT college_id FROM colleges WHERE college_code = 'CAC'), 0),
  ('317', '317', '?room=317', 3, (SELECT college_id FROM colleges WHERE college_code = 'CAC'), 0),
  ('318', '318', '?room=318', 3, (SELECT college_id FROM colleges WHERE college_code = 'CAC'), 0),
  ('319', '319', '?room=319', 3, (SELECT college_id FROM colleges WHERE college_code = 'COED'), 0),
  ('320', '320', '?room=320', 3, (SELECT college_id FROM colleges WHERE college_code = 'COED'), 0),
  ('321', '321', '?room=321', 3, (SELECT college_id FROM colleges WHERE college_code = 'COED'), 0),
  ('322', '322', '?room=322', 3, (SELECT college_id FROM colleges WHERE college_code = 'COED'), 0),
  ('323', '323', '?room=323', 3, (SELECT college_id FROM colleges WHERE college_code = 'COED'), 0),
  ('324', '324', '?room=324', 3, (SELECT college_id FROM colleges WHERE college_code = 'COED'), 0);

-- 12 rooms are restricted (restricted = 1): 101-104 (College of Engineering) and 210, 213-219 (College of Medicine). Only professors
-- of that college can reserve them. The college on every other room is only a label, and anyone can book those rooms.
-- Room numbers 210-214 exist twice on floor 2, so the labels are CM 210 / CNAHS 210 / CAC 211 ...
-- The real names of the special rooms (Physics Laboratory, Dean's Office ...) are shown by the website.

INSERT INTO settings (setting_key, setting_value) VALUES
  ('max_active_bookings',   '4'),     -- most hand-made reservations one professor can hold
  ('max_hours',             '3'),     -- longest single reservation
  ('check_in_grace_minutes','15'),    -- check-in opens this many minutes before the start
  ('check_in_late_minutes','5'),      -- a professor may be this late; then the room is released
  ('slot_minutes',          '30'),    -- booking step
  ('day_start',             '07:00'),
  ('day_end',               '19:00');

-- Create the first admin account with backend/tools/create-admin.js (npm run create-admin) or npm run seed-demo,
-- so no password is stored in this file.

-- Equipment of the special rooms (a plain text note on the room). Edit these to match the real equipment.
UPDATE rooms SET equipment = 'Engineering laboratory equipment' WHERE room_label IN ('101', '102', '103', '104');
UPDATE rooms SET equipment = 'College of Medicine laboratory equipment' WHERE restricted = 1 AND college_id = (SELECT college_id FROM colleges WHERE college_code = 'CM');
