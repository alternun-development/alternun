import { ArgumentsHost, Catch, ExceptionFilter, HttpException } from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';

export interface ApiErrorBody {
  statusCode: number;
  code: string;
  message: string;
  requestId: string;
  details?: unknown;
  fieldErrors?: unknown;
}

const reasonStatus: Readonly<Record<string, number>> = {
  VALIDATION_FAILED: 400,
  INVALID_LOCALE: 400,
  INVALID_PAGINATION: 400,
  ADMIN_AUTH_REQUIRED: 401,
  USER_AUTH_REQUIRED: 401,
  PERMISSION_DENIED: 403,
  ENTERPRISE_SCOPE_DENIED: 403,
  PROJECT_SCOPE_DENIED: 403,
  ROLE_ESCALATION_DENIED: 403,
  PROTECTED_FIELD_WRITE_DENIED: 403,
  BRAND_ASSET_WRITE_DENIED: 403,
  SELF_MEMBERSHIP_CHANGE_DENIED: 403,
  ENTERPRISE_NOT_FOUND: 404,
  PROJECT_NOT_FOUND: 404,
  MEDIA_NOT_FOUND: 404,
  ACTIVITY_NOT_FOUND: 404,
  COMPLETION_NOT_FOUND: 404,
  COMPLETION_SELF_APPROVAL_DENIED: 403,
  MEMBERSHIP_NOT_FOUND: 404,
  COMMENT_NOT_FOUND: 404,
  PARTICIPANT_NOT_FOUND: 404,
  CLIENT_NOT_FOUND: 404,
  USER_NOT_FOUND: 404,
  PROJECT_TYPE_NOT_FOUND: 404,
  MEDAL_NOT_FOUND: 404,
  HONOR_AWARD_NOT_FOUND: 404,
  HONOR_AWARD_RECIPIENT_NOT_FOUND: 404,
  HONOR_AWARD_ALREADY_GRANTED: 409,
  HONOR_AWARD_NOT_CLAIMABLE: 409,
  HONOR_AWARD_AUDIENCE_MISMATCH: 422,
  HONOR_AWARD_AIRS_NOT_CONFIGURED: 409,
  HONOR_CODE_INVALID: 404,
  HONOR_CODE_NOT_FOUND: 404,
  HONOR_CODE_REVOKED: 410,
  HONOR_CODE_EXPIRED: 410,
  HONOR_CODE_NOT_STARTED: 409,
  HONOR_CODE_EXHAUSTED: 409,
  HONOR_CODE_ALREADY_REDEEMED: 409,
  HONOR_CODE_ISSUER_INACTIVE: 409,
  HONOR_CODE_ACCOUNT_UNVERIFIED: 403,
  HONOR_CODE_CREATOR_EMAIL_REQUIRED: 403,
  HONOR_CODE_RATE_LIMITED: 429,
  PRODUCT_NOT_FOUND: 404,
  ENTERPRISE_SLUG_CONFLICT: 409,
  ENTERPRISE_NOT_ACTIVE: 409,
  PROJECT_SLUG_CONFLICT: 409,
  SORT_ORDER_INVALID: 422,
  PROJECT_SLUG_IMMUTABLE: 409,
  PROJECT_STATUS_TRANSITION_INVALID: 409,
  PRIMARY_ENTERPRISE_REQUIRED: 409,
  MEDIA_KIND_CONFLICT: 409,
  ENTERPRISE_RELATION_CONFLICT: 409,
  ACTIVITY_CODE_CONFLICT: 409,
  ACTIVITY_STATUS_TRANSITION_INVALID: 409,
  COMPLETION_DUPLICATE: 409,
  COMPLETION_STATUS_INVALID: 409,
  ACTIVITY_NOT_AWARDABLE: 409,
  ACTIVITY_NOT_STARTED: 409,
  ACTIVITY_ENDED: 409,
  ACTIVITY_AWARD_LIMIT_REACHED: 409,
  AIRS_ALREADY_AWARDED: 409,
  AIRS_ALREADY_REVERSED: 409,
  AIRS_NOT_AWARDED: 409,
  MEMBERSHIP_CONFLICT: 409,
  PROJECT_TYPE_CONFLICT: 409,
  COMMENT_TRANSITION_INVALID: 409,
  PROJECT_ARCHIVED: 409,
  PARTICIPANT_CONFLICT: 409,
  CLIENT_HAS_ACCOUNT: 409,
  CLIENT_INVITATION_NOT_PENDING: 409,
  CLIENT_RESEND_NOT_APPLICABLE: 409,
  PARTICIPANT_NOT_ACTIVE: 409,
  PARTICIPANT_REQUIRED: 409,
  COMMENT_RATE_LIMITED: 429,
  PROJECT_PROPOSAL_RATE_LIMITED: 429,
  ENTERPRISE_APPLICATION_RATE_LIMITED: 429,
  CLIENT_INVITE_RATE_LIMITED: 429,
  CLIENT_RESEND_TOO_SOON: 429,
  PROJECT_PROPOSAL_INPUT_INVALID: 400,
  ENTERPRISE_APPLICATION_INPUT_INVALID: 400,
  MEDIA_ORDER_INVALID: 400,
  DEFAULT_TRANSLATION_REQUIRED: 422,
  PROJECT_NOT_PUBLISHABLE: 422,
  CATEGORY_UNSUPPORTED: 422,
  MEDIA_URL_INVALID: 422,
  MEDIA_HOST_NOT_ALLOWED: 422,
  ENTERPRISE_PARENT_INVALID: 422,
  MEDIA_ALT_REQUIRED: 422,
  STATUS_REASON_REQUIRED: 422,
  REVERSAL_REASON_REQUIRED: 422,
  AIRS_AMOUNT_OUT_OF_RANGE: 422,
  USER_NOT_ELIGIBLE: 422,
  REVOCATION_REASON_REQUIRED: 422,
  MEMBERSHIP_INPUT_INVALID: 400,
  PROJECT_TYPE_INPUT_INVALID: 400,
  MEDAL_INPUT_INVALID: 400,
  HONOR_AWARD_INPUT_INVALID: 400,
  PROJECT_TYPE_INACTIVE: 422,
  MEMBERSHIP_USER_NOT_FOUND: 422,
  COMMENT_INPUT_INVALID: 400,
  COMMENT_REASON_REQUIRED: 422,
  PARTICIPANT_INPUT_INVALID: 400,
  CLIENT_INPUT_INVALID: 400,
  CLIENT_PROOF_INVALID: 422,
  CLIENT_NAME_REQUIRED: 422,
  PARTICIPANT_REASON_REQUIRED: 422,
  AIRS_REPORT_INPUT_INVALID: 400,
  AIRS_REPORT_SELF_APPROVAL_DENIED: 403,
  AIRS_REPORT_APPROVER_NOT_ALLOWED: 403,
  AIRS_REPORT_NOT_FOUND: 404,
  AIRS_REPORT_TRANSITION_INVALID: 409,
  AIRS_REPORT_SNAPSHOT_MISMATCH: 409,
  AIRS_REPORT_RECIPIENT_NAME_REQUIRED: 422,
  AIRS_REPORT_REASON_REQUIRED: 422,
  AIRS_REPORT_MEDAL_UNAVAILABLE: 422,
  AIRS_REPORT_DOCUMENT_NUMBER_REQUIRED: 422,
  AIRS_REPORT_LOOKUP_RATE_LIMITED: 429,
  AIRS_REPORT_CLAIM_NOT_IMPLEMENTED: 501,
  ACTIVITY_REPORT_PERIOD_INVALID: 400,
  ACTIVITY_REPORT_SCOPE_INVALID: 400,
  ACTIVITY_REPORT_EMAIL_INVALID: 400,
  ACTIVITY_REPORT_RECIPIENTS_REQUIRED: 400,
  ACTIVITY_REPORT_TOO_MANY_RECIPIENTS: 400,
  ACTIVITY_REPORT_EMAIL_UNAVAILABLE: 503,
  ACTIVITY_HISTORY_ENTRY_NOT_FOUND: 404,
  MARKETPLACE_UNAVAILABLE: 503,
};

export function statusForReason(reasonCode: string): number {
  return reasonStatus[reasonCode] ?? 400;
}

export class MarketplaceApiError extends HttpException {
  constructor(
    readonly code: string,
    message: string,
    readonly details?: unknown,
    readonly fieldErrors?: unknown
  ) {
    super(message, statusForReason(code));
  }
}

export function marketplaceError(code: string, message = code, details?: unknown): never {
  throw new MarketplaceApiError(code, message, details);
}

@Catch()
export class MarketplaceExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const context = host.switchToHttp();
    const request = context.getRequest<FastifyRequest>();
    const reply = context.getResponse<FastifyReply>();
    const requestId = String(request.id ?? request.headers['x-request-id'] ?? 'unknown');

    if (exception instanceof MarketplaceApiError) {
      void reply.status(exception.getStatus()).send({
        statusCode: exception.getStatus(),
        code: exception.code,
        message: exception.message,
        requestId,
        ...(exception.details === undefined ? {} : { details: exception.details }),
        ...(exception.fieldErrors === undefined ? {} : { fieldErrors: exception.fieldErrors }),
      } satisfies ApiErrorBody);
      return;
    }

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const response = exception.getResponse();
      const rawMessage =
        typeof response === 'object' && response && 'message' in response
          ? (response as { message?: unknown }).message
          : exception.message;
      const fieldErrors = Array.isArray(rawMessage) ? rawMessage : undefined;
      const code =
        status === 401
          ? 'ADMIN_AUTH_REQUIRED'
          : status === 403
          ? 'PERMISSION_DENIED'
          : 'VALIDATION_FAILED';
      void reply.status(status).send({
        statusCode: status,
        code,
        message: Array.isArray(rawMessage) ? 'Request validation failed.' : String(rawMessage),
        requestId,
        ...(fieldErrors ? { fieldErrors } : {}),
      } satisfies ApiErrorBody);
      return;
    }

    void reply.status(500).send({
      statusCode: 500,
      code: 'INTERNAL_ERROR',
      message: 'Unexpected marketplace error.',
      requestId,
    } satisfies ApiErrorBody);
  }
}
