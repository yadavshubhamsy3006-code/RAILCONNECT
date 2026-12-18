export interface DatabaseDiagnostic {
  title: string;
  code: string;
  possibleReason: string;
  suggestedSolutions: string[];
  httpStatus: number;
}

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(message: string, statusCode = 400, code = 'BAD_REQUEST', details?: unknown) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

interface MysqlLikeError {
  code?: string;
  errno?: number;
  sqlState?: string;
  message?: string;
}

export function diagnoseDatabaseError(err: unknown): DatabaseDiagnostic {
  const e = (err ?? {}) as MysqlLikeError;
  const code = e.code || 'UNKNOWN_DB_ERROR';
  const msg = (e.message || '').toLowerCase();

  if (code === 'ECONNREFUSED') {
    return {
      title: 'DATABASE CONNECTION FAILED',
      code,
      possibleReason: 'Connection refused — MariaDB/MySQL server is stopped or not listening on the configured host/port.',
      suggestedSolutions: [
        'Start the MariaDB or MySQL Windows service (e.g. MySQL80 / MariaDB).',
        'Verify DB_HOST and DB_PORT in backend/.env (default port 3306).',
        'Confirm no firewall rule is blocking localhost:3306.',
        'Restart the backend after fixing service or .env.',
      ],
      httpStatus: 503,
    };
  }

  if (code === 'ENOTFOUND' || code === 'EAI_AGAIN') {
    return {
      title: 'DATABASE CONNECTION FAILED',
      code,
      possibleReason: 'Incorrect database hostname — DNS/host lookup failed for DB_HOST.',
      suggestedSolutions: [
        'Check DB_HOST in backend/.env (use localhost or 127.0.0.1 for local setup).',
        'Ensure there are no trailing spaces or typos in DB_HOST.',
      ],
      httpStatus: 503,
    };
  }

  if (code === 'ETIMEDOUT' || code === 'PROTOCOL_SEQUENCE_TIMEOUT' || msg.includes('timeout')) {
    return {
      title: 'DATABASE CONNECTION TIMEOUT',
      code,
      possibleReason: 'Database connection or query timed out before receiving a response.',
      suggestedSolutions: [
        'Check if the database server is overloaded or paused.',
        'Verify DB_HOST, DB_PORT, and DB_CONNECT_TIMEOUT_MS in backend/.env.',
        'Check long-running queries or locked tables.',
      ],
      httpStatus: 504,
    };
  }

  if (code === 'ER_ACCESS_DENIED_ERROR' || code === 'ER_DBACCESS_DENIED_ERROR' || e.errno === 1045 || e.errno === 1044) {
    return {
      title: 'DATABASE CONNECTION FAILED',
      code,
      possibleReason: 'Access denied for configured database user or invalid username/password.',
      suggestedSolutions: [
        'Verify DB_USER and DB_PASSWORD in backend/.env.',
        'Grant privileges on DB_NAME to DB_USER (GRANT ALL PRIVILEGES ON railconnect_db.* TO ...).',
        'Restart the backend after updating backend/.env.',
      ],
      httpStatus: 503,
    };
  }

  if (code === 'ER_BAD_DB_ERROR' || e.errno === 1049) {
    return {
      title: 'DATABASE NOT FOUND',
      code,
      possibleReason: 'The target database (DB_NAME) does not exist yet on the server.',
      suggestedSolutions: [
        'Run `npm run db:setup` to create the database and schema automatically.',
        'Verify DB_NAME in backend/.env matches the created database.',
      ],
      httpStatus: 503,
    };
  }

  if (code === 'ER_NO_SUCH_TABLE' || e.errno === 1146) {
    return {
      title: 'DATABASE SCHEMA INCOMPLETE',
      code,
      possibleReason: 'Expected database table does not exist.',
      suggestedSolutions: [
        'Run `npm run db:migrate` or `npm run db:setup` to create all required tables.',
      ],
      httpStatus: 500,
    };
  }

  if (code === 'ER_BAD_FIELD_ERROR' || e.errno === 1054) {
    return {
      title: 'DATABASE SCHEMA MISMATCH',
      code,
      possibleReason: 'A referenced column is missing in the table.',
      suggestedSolutions: [
        'Run `npm run db:migrate` to apply pending schema updates.',
        'Verify SQL query column names against the schema.',
      ],
      httpStatus: 500,
    };
  }

  if (code === 'ER_DUP_ENTRY' || e.errno === 1062) {
    return {
      title: 'DUPLICATE RECORD',
      code,
      possibleReason: 'A record with the same unique key already exists.',
      suggestedSolutions: [
        'Use a unique identifier (email, train number, station code, or PNR).',
      ],
      httpStatus: 409,
    };
  }

  if (code === 'ER_NO_REFERENCED_ROW_2' || code === 'ER_ROW_IS_REFERENCED_2' || e.errno === 1451 || e.errno === 1452) {
    return {
      title: 'FOREIGN KEY CONSTRAINT VIOLATION',
      code,
      possibleReason: 'Operation violates a relational foreign key dependency.',
      suggestedSolutions: [
        'Ensure referenced parent records exist before creating child records.',
        'Do not delete records that still have active bookings, schedules, or route references.',
      ],
      httpStatus: 409,
    };
  }

  if (code === 'ER_PARSE_ERROR' || e.errno === 1064) {
    return {
      title: 'SQL SYNTAX ERROR',
      code,
      possibleReason: 'The SQL statement contains a syntax error.',
      suggestedSolutions: ['Review SQL syntax and MariaDB/MySQL compatibility.'],
      httpStatus: 400,
    };
  }

  if (code === 'ER_CON_COUNT_ERROR' || msg.includes('pool') || msg.includes('too many connections')) {
    return {
      title: 'CONNECTION POOL EXHAUSTION',
      code,
      possibleReason: 'All database connections are currently busy or max_connections was reached.',
      suggestedSolutions: [
        'Ensure all transactions release connections in finally blocks.',
        'Check DB_CONNECTION_LIMIT in backend/.env.',
      ],
      httpStatus: 503,
    };
  }

  if (code === 'PROTOCOL_CONNECTION_LOST' || code === 'ECONNRESET') {
    return {
      title: 'DATABASE CONNECTION LOST',
      code,
      possibleReason: 'The connection to MariaDB/MySQL was dropped unexpectedly.',
      suggestedSolutions: [
        'Check if the database server restarted or timed out idle connections.',
        'Retry the request; the pool will establish a fresh connection.',
      ],
      httpStatus: 503,
    };
  }

  if (code === 'PUBLIC_KEY_RETRIEVAL_NOT_ALLOWED') {
    return {
      title: 'MYSQL 8 AUTHENTICATION HANDSHAKE BLOCKED',
      code,
      possibleReason: 'MySQL 8.0 caching_sha2_password requires public key retrieval or TLS over localhost.',
      suggestedSolutions: [
        'Ensure allowPublicKeyRetrieval: true is enabled in database pool config.',
        'Or configure the MySQL user with mysql_native_password / TLS.',
      ],
      httpStatus: 503,
    };
  }

  return {
    title: 'DATABASE ERROR',
    code,
    possibleReason: 'An unexpected database operation error occurred.',
    suggestedSolutions: [
      'Check backend logs for detailed query diagnostics.',
      'Run `npm run db:verify` to check database health.',
    ],
    httpStatus: 500,
  };
}
