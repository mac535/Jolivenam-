import { DatabaseSync } from 'node:sqlite';

export default class Database {
  constructor(filename, options = {}) {
    this.raw = new DatabaseSync(filename);
    this.open = true;
    this.inTransaction = false;
    this.name = filename;
    this.memory = filename === ':memory:';
    this.readonly = false;
  }

  exec(sql) {
    return this.raw.exec(sql);
  }

  pragma(sql, options = {}) {
    try {
      if (options.simple) {
        const stmt = this.raw.prepare('PRAGMA ' + sql);
        const row = stmt.get();
        if (row) return Object.values(row)[0];
        return undefined;
      }
      return this.raw.exec('PRAGMA ' + sql);
    } catch {
      return undefined;
    }
  }

  close() {
    this.raw.close();
    this.open = false;
  }

  transaction(fn) {
    return (...args) => {
      this.exec('BEGIN');
      try {
        const result = fn(...args);
        this.exec('COMMIT');
        return result;
      } catch (e) {
        this.exec('ROLLBACK');
        throw e;
      }
    };
  }

  prepare(sql) {
    const stmt = this.raw.prepare(sql);
    let isPluck = false;
    let isRaw = false;

    const wrapped = {
      all(...params) {
        const rows = stmt.all(...params);
        if (isPluck) return rows.map(r => Object.values(r)[0]);
        if (isRaw) return rows.map(r => Object.values(r));
        return rows;
      },
      get(...params) {
        const row = stmt.get(...params);
        if (!row) return undefined;
        if (isPluck) return Object.values(row)[0];
        if (isRaw) return Object.values(row);
        return row;
      },
      run(...params) {
        const res = stmt.run(...params);
        return {
          changes: res.changes,
          lastInsertRowid: res.lastInsertRowid,
        };
      },
      iterate(...params) {
        return stmt.iterate(...params);
      },
      pluck(toggle = true) {
        isPluck = toggle;
        return wrapped;
      },
      raw(toggle = true) {
        isRaw = toggle;
        return wrapped;
      },
      bind() {
        return wrapped;
      },
      columns() {
        return [];
      },
      database: this,
      source: sql,
      reader: sql.trim().toUpperCase().startsWith('SELECT'),
    };

    return wrapped;
  }
}
