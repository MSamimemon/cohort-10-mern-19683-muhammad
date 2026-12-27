// Run with: npm run check
// Tells you in plain language why the backend cannot log anyone in.
const fs = require('fs');
const path = require('path');

const REQUIRED = {
  users: ['id', 'name', 'email', 'password_hash', 'created_at'],
  notes: ['id', 'user_id', 'title', 'content', 'created_at', 'updated_at'],
};

// Reads rows and adds context to any failure without hiding it (the CLI at the bottom reports it).
async function ask(conn, what, sql, params) {
  try {
    const [rows] = await conn.query(sql, params);
    return rows;
  } catch (err) {
    err.message = `Could not read ${what}: ${err.message}`;
    throw err;
  }
}

const FK_SQL = `SELECT rc.constraint_name AS name, rc.delete_rule AS rule
  FROM information_schema.referential_constraints rc
  JOIN information_schema.key_column_usage k
    ON k.constraint_schema = rc.constraint_schema AND k.constraint_name = rc.constraint_name AND k.table_name = rc.table_name
  WHERE rc.constraint_schema = ? AND rc.table_name = 'notes' AND rc.referenced_table_name = 'users'
    AND k.column_name = 'user_id' AND k.referenced_table_schema = ? AND k.referenced_column_name = 'id'`;
const FK_REPAIR = 'ALTER TABLE notes ADD CONSTRAINT fk_notes_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;';

// Takes any object with query(sql, params) so it can be tested without MySQL.
async function diagnose(conn, dbName) {
  const problems = [];
  const tables = await ask(conn, 'the table list', 'SELECT table_name AS name FROM information_schema.tables WHERE table_schema = ?', [dbName]);
  const have = tables.map((t) => String(t.name || t.TABLE_NAME).toLowerCase());
  const found = {};
  for (const [table, columns] of Object.entries(REQUIRED)) {
    if (!have.includes(table)) {
      problems.push(`Table "${table}" is missing. Run backend/schema.sql in MySQL Workbench.`);
      continue;
    }
    const cols = await ask(conn, `the columns of ${table}`, 'SELECT column_name AS name, is_nullable AS nullable FROM information_schema.columns WHERE table_schema = ? AND table_name = ?', [dbName, table]);
    const names = cols.map((c) => String(c.name || c.COLUMN_NAME).toLowerCase());
    found[table] = names;
    const ownerColumn = cols.find((c) => String(c.name || c.COLUMN_NAME).toLowerCase() === 'user_id');
    if (table === 'notes' && ownerColumn && String(ownerColumn.nullable || ownerColumn.IS_NULLABLE || '').toUpperCase() === 'YES') {
      problems.push('Column notes.user_id allows NULL, so a note can exist without an owner. Run: DELETE FROM notes WHERE user_id IS NULL; ALTER TABLE notes MODIFY user_id INT NOT NULL;');
    }
    const missing = columns.filter((c) => !names.includes(c));
    if (missing.length) problems.push(`Table "${table}" has no column: ${missing.join(', ')}. Compare it with backend/schema.sql (for example, rename pass_hash to password_hash).`);
  }
  // Login relies on MySQL to keep one account per email, so a unique index on email alone is required.
  if (have.includes('users')) {
    const unique = await ask(
      conn,
      'the indexes of users',
      'SELECT index_name AS name FROM information_schema.statistics WHERE table_schema = ? AND table_name = ? AND non_unique = 0 GROUP BY index_name HAVING COUNT(*) = 1 AND MIN(column_name) = ?',
      [dbName, 'users', 'email']
    );
    if (!unique.length) problems.push('Table "users" has no UNIQUE index on email, so two accounts could share one email. Run: ALTER TABLE users ADD UNIQUE (email);');
  }
  // Every note must belong to a user, and deleting a user must delete their notes.
  if (have.includes('users') && (found.notes || []).includes('user_id')) {
    const fks = await ask(conn, 'the foreign keys of notes', FK_SQL, [dbName, dbName]);
    if (!fks.length) {
      problems.push(`Table "notes" has no foreign key from user_id to users(id) in this database, so a note can exist without an owner. If user_id has a foreign key that points somewhere else, drop it first (SHOW CREATE TABLE notes shows its name). Then remove orphan notes and add the key: DELETE FROM notes WHERE user_id NOT IN (SELECT id FROM users); ${FK_REPAIR}`);
    } else if (!fks.some((fk) => String(fk.rule || fk.DELETE_RULE).toUpperCase() === 'CASCADE')) {
      const name = String(fks[0].name || fks[0].CONSTRAINT_NAME).replace(/`/g, '``');
      problems.push(`The foreign key on notes.user_id does not use ON DELETE CASCADE, so deleting a user would leave their notes behind or fail. Run: ALTER TABLE notes DROP FOREIGN KEY \`${name}\`; ${FK_REPAIR}`);
    }
  }
  return problems;
}

function explain(err) {
  if (err.code === 'ECONNREFUSED') return 'MySQL is not running on that host and port. Start the MySQL80 service (Win+R, services.msc) and check DB_HOST and DB_PORT in .env.';
  if (err.code === 'ER_ACCESS_DENIED_ERROR') return 'MySQL rejected the user or password. Check DB_USER and DB_PASSWORD in backend/.env. The API should use the restricted notes_app account from backend/db/create-app-user.sql, not root.';
  if (err.code === 'ER_DBACCESS_DENIED_ERROR') return 'That MySQL account has no access to the database. Run backend/db/create-app-user.sql as an administrator, or fix DB_USER.';
  if (err.code === 'ER_BAD_DB_ERROR') return 'The database does not exist. Run backend/schema.sql in MySQL Workbench to create it.';
  return err.message;
}

async function main() {
  const envFile = path.join(__dirname, '..', '.env');
  if (!fs.existsSync(envFile)) {
    console.log('FAIL  backend/.env does not exist. Copy .env.example to .env and fill in DB_PASSWORD and JWT_SECRET.');
    process.exit(1);
  }
  const config = require('../src/config');
  const mysql = require('mysql2/promise');
  let conn;
  try {
    conn = await mysql.createConnection(config.db);
  } catch (err) {
    console.log(`FAIL  Cannot connect to MySQL: ${explain(err)}`);
    process.exit(1);
  }
  console.log(`OK    Connected to MySQL database "${config.db.database}" as ${config.db.user}.`);
  if (config.db.user === 'root') console.log('WARN  The API is connecting as MySQL root. Create a restricted account with backend/db/create-app-user.sql and use it as DB_USER.');
  let problems;
  try {
    problems = await diagnose(conn, config.db.database);
  } finally {
    try {
      await conn.end();
    } catch (err) {
      console.log(`WARN  Could not close the connection cleanly: ${err.message}`);
    }
  }
  if (problems.length) {
    problems.forEach((p) => console.log(`FAIL  ${p}`));
    process.exit(1);
  }
  console.log('OK    Tables and columns look right. Start the API with: npm run dev');
}

if (require.main === module) main().catch((err) => { console.log(`FAIL  ${err.message}`); process.exit(1); });

module.exports = { diagnose, explain };
