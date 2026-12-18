import fs from 'node:fs/promises';
import path from 'node:path';
import type { Connection } from 'mysql2/promise';

export function parseSqlStatements(rawSql: string): string[] {
  const lines = rawSql.replace(/\r\n/g, '\n').split('\n');
  let delimiter = ';';
  let buffer = '';
  const statements: string[] = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('--')) {
      continue;
    }

    const delimMatch = trimmed.match(/^DELIMITER\s+(\S+)$/i);
    if (delimMatch) {
      if (buffer.trim()) {
        statements.push(buffer.trim());
        buffer = '';
      }
      delimiter = delimMatch[1];
      continue;
    }

    buffer += (buffer ? '\n' : '') + line;

    while (buffer.trimEnd().endsWith(delimiter)) {
      const endIdx = buffer.lastIndexOf(delimiter);
      const stmt = buffer.slice(0, endIdx).trim();
      if (stmt) {
        statements.push(stmt);
      }
      buffer = buffer.slice(endIdx + delimiter.length);
      if (!buffer.trim()) {
        buffer = '';
        break;
      }
    }
  }

  if (buffer.trim()) {
    statements.push(buffer.trim());
  }

  return statements;
}

export async function runSqlFile(conn: Connection, filePath: string): Promise<number> {
  const absolute = path.resolve(filePath);
  const content = await fs.readFile(absolute, 'utf-8');
  const statements = parseSqlStatements(content);

  for (const stmt of statements) {
    await conn.query(stmt);
  }
  return statements.length;
}
