-- Creates the account the API uses at runtime. Run it once as a MySQL administrator (for example root)
-- in MySQL Workbench, after schema.sql. The app only needs to read and write rows, so it gets no other rights.
--
-- 1. Replace 'choose-a-strong-password' with a real password.
-- 2. Put the same password in backend/.env as DB_PASSWORD and set DB_USER=notes_app.
-- Keep using root only for installing or changing the schema.
--
-- The underscore in the database name is escaped on purpose. In a GRANT, an unescaped _ matches any single
-- character, so notes_app.* would also cover databases such as notesXapp.
-- If you already ran an older version of this file, run this line first to remove the wider grant:
--   REVOKE SELECT, INSERT, UPDATE, DELETE ON notes_app.* FROM 'notes_app'@'localhost';

CREATE USER IF NOT EXISTS 'notes_app'@'localhost' IDENTIFIED BY 'choose-a-strong-password';
GRANT SELECT, INSERT, UPDATE, DELETE ON `notes\_app`.* TO 'notes_app'@'localhost';
