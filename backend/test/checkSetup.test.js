const { expect } = require('chai');
const { diagnose, explain } = require('../scripts/checkSetup');

const fkOk = [{ name: 'notes_ibfk_1', rule: 'CASCADE' }];
const fakeConn = (schema, { uniqueEmail = true, fk = fkOk, nullableOwner = false } = {}) => ({
  async query(sql, params) {
    if (sql.includes('information_schema.tables')) return [Object.keys(schema).map((name) => ({ name }))];
    if (sql.includes('information_schema.statistics')) return [uniqueEmail ? [{ name: 'email' }] : []];
    if (sql.includes('information_schema.referential_constraints')) return [fk];
    return [(schema[params[1]] || []).map((name) => ({ name, nullable: nullableOwner && params[1] === 'notes' && name === 'user_id' ? 'YES' : 'NO' }))];
  },
});

describe('setup checker', () => {
  const good = {
    users: ['id', 'name', 'email', 'password_hash', 'created_at'],
    notes: ['id', 'user_id', 'title', 'content', 'created_at', 'updated_at'],
  };

  it('reports no problems for the correct schema', async () => {
    expect(await diagnose(fakeConn(good), 'notes_app')).to.deep.equal([]);
  });

  it('spots a users table without a unique email index', async () => {
    const problems = await diagnose(fakeConn(good, { uniqueEmail: false }), 'notes_app');
    expect(problems).to.have.length(1);
    expect(problems[0]).to.include('UNIQUE index on email');
  });

  it('does not look for the index when the users table is missing', async () => {
    const problems = await diagnose(fakeConn({ notes: good.notes }, { uniqueEmail: false }), 'notes_app');
    expect(problems).to.have.length(1);
    expect(problems[0]).to.include('"users" is missing');
  });

  it('spots a notes table without the foreign key and gives a repair that removes orphans first', async () => {
    const problems = await diagnose(fakeConn(good, { fk: [] }), 'notes_app');
    expect(problems).to.have.length(1);
    expect(problems[0]).to.include('no foreign key').and.include('DELETE FROM notes WHERE user_id NOT IN');
  });

  it('spots a foreign key that does not cascade', async () => {
    const problems = await diagnose(fakeConn(good, { fk: [{ name: 'notes_ibfk_1', rule: 'RESTRICT' }] }), 'notes_app');
    expect(problems).to.have.length(1);
    expect(problems[0]).to.include('ON DELETE CASCADE').and.include('DROP FOREIGN KEY `notes_ibfk_1`');
  });

  it('does not report the foreign key when notes has no user_id column', async () => {
    const problems = await diagnose(fakeConn({ ...good, notes: ['id', 'title', 'content', 'created_at', 'updated_at'] }, { fk: [] }), 'notes_app');
    expect(problems).to.have.length(1);
    expect(problems[0]).to.include('no column: user_id');
  });

  it('spots a notes.user_id column that allows NULL', async () => {
    const problems = await diagnose(fakeConn(good, { nullableOwner: true }), 'notes_app');
    expect(problems).to.have.length(1);
    expect(problems[0]).to.include('allows NULL').and.include('MODIFY user_id INT NOT NULL');
  });

  it('escapes a backtick in the constraint name of the printed repair command', async () => {
    const problems = await diagnose(fakeConn(good, { fk: [{ name: 'we`ird', rule: 'RESTRICT' }] }), 'notes_app');
    expect(problems[0]).to.include('DROP FOREIGN KEY `we``ird`;');
  });

  it('only accepts a foreign key whose parent table is in the same database', async () => {
    const calls = [];
    const conn = { query: async (sql, params) => { calls.push({ sql, params }); return fakeConn(good).query(sql, params); } };
    await diagnose(conn, 'notes_app');
    const fkCall = calls.find((c) => c.sql.includes('referential_constraints'));
    expect(fkCall.sql).to.include('referenced_table_schema = ?');
    expect(fkCall.params).to.deep.equal(['notes_app', 'notes_app']);
  });

  it('adds context to database errors without hiding them', async () => {
    const broken = { query: async () => { throw Object.assign(new Error('boom'), { code: 'ER_X' }); } };
    try {
      await diagnose(broken, 'notes_app');
      throw new Error('expected a rejection');
    } catch (err) {
      expect(err.message).to.include('Could not read the table list').and.include('boom');
      expect(err.code).to.equal('ER_X');
    }
  });

  it('spots the pass_hash column mistake', async () => {
    const problems = await diagnose(fakeConn({ ...good, users: ['id', 'name', 'email', 'pass_hash', 'created_at'] }), 'notes_app');
    expect(problems).to.have.length(1);
    expect(problems[0]).to.include('password_hash');
  });

  it('spots a missing table', async () => {
    const problems = await diagnose(fakeConn({ users: good.users }), 'notes_app');
    expect(problems[0]).to.include('"notes" is missing');
  });

  it('explains common connection errors in plain language', () => {
    expect(explain({ code: 'ECONNREFUSED' })).to.include('not running');
    expect(explain({ code: 'ER_ACCESS_DENIED_ERROR' })).to.include('DB_PASSWORD').and.include('notes_app');
    expect(explain({ code: 'ER_DBACCESS_DENIED_ERROR' })).to.include('create-app-user.sql');
    expect(explain({ code: 'ER_BAD_DB_ERROR' })).to.include('schema.sql');
  });
});
