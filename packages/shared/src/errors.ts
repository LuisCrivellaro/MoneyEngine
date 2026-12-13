/** Erro base do MoneyEngine. `code` é estável e pode ser usado por scripts e testes. */
export class MoneyEngineError extends Error {
  readonly code: string;
  readonly details: Record<string, unknown> | undefined;
  constructor(code: string, message: string, details?: Record<string, unknown>) {
    super(message);
    this.name = new.target.name;
    this.code = code;
    this.details = details;
  }
}

export class ValidationError extends MoneyEngineError {
  constructor(message: string, details?: Record<string, unknown>) {
    super('VALIDATION', message, details);
  }
}
export class NotFoundError extends MoneyEngineError {
  constructor(message: string, details?: Record<string, unknown>) {
    super('NOT_FOUND', message, details);
  }
}
export class ConflictError extends MoneyEngineError {
  constructor(message: string, details?: Record<string, unknown>) {
    super('CONFLICT', message, details);
  }
}
export class LockTimeoutError extends MoneyEngineError {
  constructor(message: string, details?: Record<string, unknown>) {
    super('LOCK_TIMEOUT', message, details);
  }
}
export class PermissionDeniedError extends MoneyEngineError {
  constructor(message: string, details?: Record<string, unknown>) {
    super('PERMISSION_DENIED', message, details);
  }
}
export class SecretDetectedError extends MoneyEngineError {
  constructor(message: string, details?: Record<string, unknown>) {
    super('SECRET_DETECTED', message, details);
  }
}
export class LimitExceededError extends MoneyEngineError {
  constructor(message: string, details?: Record<string, unknown>) {
    super('LIMIT_EXCEEDED', message, details);
  }
}
export class OperationPausedError extends MoneyEngineError {
  constructor(message = 'Operação pausada. Nenhuma tarefa é executada até "me ops resume".') {
    super('OPERATION_PAUSED', message);
  }
}
export class NotConnectedError extends MoneyEngineError {
  constructor(integration: string) {
    super(
      'NOT_CONNECTED',
      `Integração "${integration}" pendente: ainda não conectada (sem conta nem credenciais).`,
      {
        integration,
      },
    );
  }
}
export class ConfigError extends MoneyEngineError {
  constructor(message: string, details?: Record<string, unknown>) {
    super('CONFIG', message, details);
  }
}
