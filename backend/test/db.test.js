const { expect } = require('chai');
const sinon = require('sinon');
const mysql = require('mysql2/promise');
const db = require('../src/db');

describe('db', () => {
  afterEach(() => sinon.restore());

  it('close does nothing when no pool was opened', async () => {
    await db.close();
  });

  it('close rethrows a shutdown failure and forgets the broken pool', async () => {
    const pool = { query: sinon.stub().resolves([[]]), end: sinon.stub().rejects(new Error('socket hang up')) };
    sinon.stub(mysql, 'createPool').returns(pool);
    await db.query('SELECT 1');
    try {
      await db.close();
      throw new Error('expected a rejection');
    } catch (err) {
      expect(err.message).to.equal('socket hang up');
    }
    await db.close(); // the failed pool was dropped, so this is a no-op
    expect(pool.end.calledOnce).to.equal(true);
  });
});
