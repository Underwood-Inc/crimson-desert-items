export type SqlValue = string | number | null | bigint | Uint8Array

export interface SqlClient {
  all<T>(sql: string, params?: SqlValue[]): T[]
  get<T>(sql: string, params?: SqlValue[]): T | undefined
}
