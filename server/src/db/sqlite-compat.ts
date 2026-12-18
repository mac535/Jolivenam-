import { DatabaseSync } from 'node:sqlite';

export default class Database {
  raw: DatabaseSync;
  open: boolean;
  inTransaction: boolean;
  name: string;
  memory: boolean;
  readonly: boolean;

  constructor(filename: string, _options: Record<string, any> = {}) {
    this.raw = new DatabaseSync(filename);
    this.open = true;
    this.inTransaction = false;
    this.name = filename;
    this.memory = filename === ':memory:';
    this.readonly = false;
  }

  exec(sql: string): void {
    this.raw.exec(sql);
  }

  pragma(sql: string, options: { simple?: boolean } = {}): any {
    try {
      if (options.simple) {
        const stmt = this.raw.prepare('PRAGMA ' + sql);
        const row = stmt.get() as Record<string, any> | undefined;
        if (row) return Object.values(row)[0];
        return undefined;
      }
      return this.raw.exec('PRAGMA ' + sql);
    } catch {
      return undefined;
    }
  }

  close(): void {
    this.raw.close();
    this.open = false;
  }

  transaction<T extends (...args: any[]) => any>(fn: T): T {
    return ((...args: any[]) => {
      this.exec('BEGIN');
      try {
        const result = fn(...args);
        this.exec('COMMIT');
        return result;
      } catch (e) {
        this.exec('ROLLBACK');
        throw e;
      }
    }) as T;
  }

  prepare(sql: string): any {
    const stmt = this.raw.prepare(sql);
    let isPluck = false;
    let isRaw = false;

    const wrapped = {
      all(...params: any[]) {
        const rows = stmt.all(...params) as Record<string, any>[];
        if (isPluck) {
          return rows.map(r => Object.values(r)[0]);
        }
        if (isRaw) {
          return rows.map(r => Object.values(r));
        }
        return rows;
      },
      get(...params: any[]) {
        const row = stmt.get(...params) as Record<string, any> | undefined;
        if (!row) return undefined;
        if (isPluck) {
          return Object.values(row)[0];
        }
        if (isRaw) {
          return Object.values(row);
        }
        return row;
      },
      run(...params: any[]) {
        const res = stmt.run(...params);
        return {
          changes: res.changes,
          lastInsertRowid: res.lastInsertRowid,
        };
      },
      iterate(...params: any[]) {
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
      bind(..._params: any[]) {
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
