import type {
  ActivityReport,
  ActivityReportRecipient,
  ActivityReportSendResult,
} from '../../marketplace/activity-reports.types';

export type ReportState =
  | { kind: 'loading' }
  | { kind: 'success'; data: ActivityReport }
  | { kind: 'error'; error: unknown };

export type RecipientsState =
  | { kind: 'loading' }
  | { kind: 'success'; data: ActivityReportRecipient[] }
  | { kind: 'error'; error: unknown };

export type SendState =
  | { kind: 'idle' }
  | { kind: 'sending' }
  | { kind: 'done'; result: ActivityReportSendResult }
  | { kind: 'error'; error: unknown };

export type SimpleTableProps = {
  headers: string[];
  rows: string[][];
};

export type ReportViewProps = {
  report: ActivityReport;
};
