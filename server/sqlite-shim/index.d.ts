declare class Database {
  constructor(filename: string, options?: any);
  exec(sql: string): void;
  pragma(sql: string, options?: any): any;
  close(): void;
  transaction(fn: any): any;
  prepare(sql: string): any;
}
export default Database;
