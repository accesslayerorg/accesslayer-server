import { ErrorCode, ErrorCodeType } from '../constants/error.constants';

export class AppError extends Error {
   readonly status: number;
   readonly statusCode: number;
   readonly code: ErrorCodeType;
   readonly errorCode: ErrorCodeType;

   constructor(status: number, code: ErrorCodeType, message: string) {
      super(message);
      this.name = new.target.name;
      this.status = status;
      this.statusCode = status;
      this.code = code;
      this.errorCode = code;
      Error.captureStackTrace(this, new.target);
   }
}

export class BadRequestError extends AppError {
   constructor(message: string, code: ErrorCodeType = ErrorCode.BAD_REQUEST) {
      super(400, code, message);
   }
}

export class ValidationError extends BadRequestError {
   constructor(message: string) {
      super(message, ErrorCode.VALIDATION_ERROR);
   }
}

export class UnauthorizedError extends AppError {
   constructor(message = 'Unauthorized access') {
      super(401, ErrorCode.UNAUTHORIZED, message);
   }
}

export class ForbiddenError extends AppError {
   constructor(message = 'Access forbidden') {
      super(403, ErrorCode.FORBIDDEN, message);
   }
}

export class NotFoundError extends AppError {
   constructor(message: string) {
      super(404, ErrorCode.NOT_FOUND, message);
   }
}

export class ConflictError extends AppError {
   constructor(message: string) {
      super(409, ErrorCode.CONFLICT, message);
   }
}

export class UnprocessableEntityError extends AppError {
   constructor(message: string) {
      super(422, ErrorCode.UNPROCESSABLE_ENTITY, message);
   }
}

export class ServiceUnavailableError extends AppError {
   constructor(message: string) {
      super(503, ErrorCode.SERVICE_UNAVAILABLE, message);
   }
}
