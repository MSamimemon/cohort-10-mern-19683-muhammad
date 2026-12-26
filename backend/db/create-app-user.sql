-- Creates the account the API uses at runtime. Run it once as a MySQL administrator (for example root)
-- in MySQL Workbench, after schema.sql. The app only needs to read and write rows, so it gets no other rights.
--
-- 1. Replace 'choose-a-strong-password' with a real password.
-- 2. Put the same password in backend/.env as DB_PASSWORD and set DB_USER=notes_app.
-- Keep using root only for installing or changing the schema.

CREATE USER IF NOT EXISTS 'notes_app'@'localhost' IDENTIFIED BY 'choose-a-strong-password';
GRANT SELECT, INSERT, UPDATE, DELETE ON notes_app.* TO 'notes_app'@'localhost';
