export class AppError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number,
    public readonly code: string
  ) {
    super(message);
  }
}

export class AccessDeniedError extends AppError {
  constructor(message = "Acceso denegado") {
    super(message, 403, "ACCESS_DENIED");
  }
}

export class NotFoundError extends AppError {
  constructor(message = "Recurso no encontrado") {
    super(message, 404, "NOT_FOUND");
  }
}

export class AuthenticationError extends AppError {
  constructor(message = "Autenticacion requerida") {
    super(message, 401, "AUTHENTICATION_REQUIRED");
  }
}
