import { Module } from '@nestjs/common';
import { AdminAuthGuard } from '../../common/admin-auth/admin-auth.nest.guard';
import {
  MarketplaceEnterpriseAdminController,
  MarketplaceEnterprisePublicController,
  MarketplaceActivityAdminController,
  MarketplaceCompletionAdminController,
  MarketplaceProjectAdminController,
  MarketplacePublicController,
} from './marketplace.controller';
import { MarketplaceExceptionFilter } from './marketplace.errors';
import { MarketplaceAdminGuard } from './marketplace.guard';
import {
  createMarketplaceSupabaseClient,
  MARKETPLACE_SUPABASE,
  MarketplaceAdminRepository,
  MarketplacePublicRepository,
} from './marketplace.repository';
import { MarketplaceAdminService, MarketplacePublicService } from './marketplace.service';
import { MarketplaceActivityRepository } from './marketplace-activity.repository';
import { MarketplaceActivityService } from './marketplace-activity.service';
import { MarketplaceMembershipAdminController } from './marketplace-membership.controller';
import { MarketplaceMembershipRepository } from './marketplace-membership.repository';
import { MarketplaceMembershipService } from './marketplace-membership.service';
import {
  MarketplaceCommentAdminController,
  MarketplaceCommentPublicController,
} from './marketplace-comment.controller';
import { MarketplaceCommentRepository } from './marketplace-comment.repository';
import {
  MARKETPLACE_COMMENT_USER_RESOLVER,
  MarketplaceCommentService,
  marketplaceCommentUserResolver,
} from './marketplace-comment.service';
import { MarketplaceParticipantAdminController } from './marketplace-participant.controller';
import { MarketplaceParticipantRepository } from './marketplace-participant.repository';
import { MarketplaceParticipantService } from './marketplace-participant.service';
import {
  MarketplaceEnterpriseAuditAdminController,
  MarketplaceProjectAuditAdminController,
} from './marketplace-audit.controller';
import { MarketplaceAuditRepository } from './marketplace-audit.repository';
import { MarketplaceAuditService } from './marketplace-audit.service';
import { ProjectProposalController } from './project-proposal.controller';
import { ProjectProposalRepository } from './project-proposal.repository';
import { PROJECT_PROPOSAL_EMAIL_SENDER, ProjectProposalService } from './project-proposal.service';
import { sendAirsEmail } from '../airs/airs.email';
import {
  AirsReportAdminController,
  AirsReportMeController,
  AirsReportProjectAdminController,
} from './airs-report.controller';
import { AirsReportRepository } from './airs-report.repository';
import { AirsReportService } from './airs-report.service';
import {
  ProjectTypeAdminController,
  ProjectTypeAssignmentController,
} from './project-type.controller';
import {
  ProjectAccessController,
  ProjectAccessRepository,
  ProjectAccessService,
} from './project-access';
import { MedalAdminController } from './medal.controller';
import {
  EnterpriseHonorAwardController,
  EnterpriseHonorAwardPublicController,
  HonorAwardAdminController,
  HonorAwardAdminDeskController,
  HonorAwardMeController,
  ProjectHonorAwardPublicController,
} from './honor-award.controller';
import { HonorAwardRepository } from './honor-award.repository';
import { HonorAwardService } from './honor-award.service';
import { MedalRepository } from './medal.repository';
import { MedalService } from './medal.service';
import { ACTIVITY_REPORT_EMAIL_SENDER, ActivityReportService } from './activity-report.service';
import { ActivityReportController } from './activity-report.controller';
import { ActivityReportRepository } from './activity-report.repository';
import { ActivityHistoryRepository } from './activity-history.repository';
import { ActivityHistoryService } from './activity-history.service';
import { AdminNotificationController } from './admin-notification.controller';
import { AdminNotificationRepository } from './admin-notification.repository';
import { AdminNotificationService } from './admin-notification.service';
import { ProjectTypeRepository } from './project-type.repository';
import { ProjectTypeService } from './project-type.service';
import { AUTHENTIK_GROUP_SYNC, createAuthentikGroupSync } from './authentik-group-sync';
import { AdminAccessController } from './admin-access.controller';
import { EnterpriseApplicationController } from './enterprise-application.controller';
import { EnterpriseApplicationRepository } from './enterprise-application.repository';
import { EnterpriseApplicationService } from './enterprise-application.service';
import { ProjectManageController } from './project-manage.controller';
import { EnterpriseManageController } from './enterprise-manage.controller';
import { ProjectManageAccess } from './project-manage.service';
import { ProjectClientRepository } from './project-client.repository';
import { ProjectClientService } from './project-client.service';
import { AdminAccessRepository, AdminAccessService } from './admin-access.service';

@Module({
  controllers: [
    AdminAccessController,
    ProjectManageController,
    EnterpriseManageController,
    MarketplacePublicController,
    MarketplaceEnterprisePublicController,
    MarketplaceEnterpriseAdminController,
    MarketplaceProjectAdminController,
    MarketplaceActivityAdminController,
    MarketplaceCompletionAdminController,
    MarketplaceMembershipAdminController,
    MarketplaceCommentPublicController,
    MarketplaceCommentAdminController,
    MarketplaceParticipantAdminController,
    MarketplaceProjectAuditAdminController,
    MarketplaceEnterpriseAuditAdminController,
    ProjectProposalController,
    EnterpriseApplicationController,
    AirsReportProjectAdminController,
    AirsReportAdminController,
    AirsReportMeController,
    ProjectTypeAdminController,
    ProjectTypeAssignmentController,
    AdminNotificationController,
    ActivityReportController,
    MedalAdminController,
    HonorAwardAdminController,
    HonorAwardAdminDeskController,
    HonorAwardMeController,
    EnterpriseHonorAwardController,
    EnterpriseHonorAwardPublicController,
    ProjectHonorAwardPublicController,
    ProjectAccessController,
  ],
  providers: [
    { provide: MARKETPLACE_SUPABASE, useFactory: () => createMarketplaceSupabaseClient() },
    MarketplacePublicRepository,
    AdminAccessRepository,
    AdminAccessService,
    ProjectManageAccess,
    ProjectClientRepository,
    ProjectClientService,
    MarketplaceAdminRepository,
    MarketplaceActivityRepository,
    MarketplaceMembershipRepository,
    MarketplaceCommentRepository,
    MarketplaceParticipantRepository,
    MarketplaceAuditRepository,
    ProjectProposalRepository,
    EnterpriseApplicationRepository,
    MarketplacePublicService,
    MarketplaceAdminService,
    MarketplaceActivityService,
    MarketplaceMembershipService,
    MarketplaceCommentService,
    MarketplaceParticipantService,
    MarketplaceAuditService,
    ProjectProposalService,
    EnterpriseApplicationService,
    AirsReportRepository,
    AirsReportService,
    ProjectTypeRepository,
    ProjectTypeService,
    AdminNotificationRepository,
    AdminNotificationService,
    ActivityReportRepository,
    ActivityReportService,
    ActivityHistoryRepository,
    ActivityHistoryService,
    MedalRepository,
    MedalService,
    HonorAwardRepository,
    HonorAwardService,
    ProjectAccessRepository,
    ProjectAccessService,
    {
      provide: AUTHENTIK_GROUP_SYNC,
      useFactory: () =>
        createAuthentikGroupSync({
          env: process.env,
          fetch: (url, init) => fetch(url, init as RequestInit),
        }),
    },
    { provide: PROJECT_PROPOSAL_EMAIL_SENDER, useValue: sendAirsEmail },
    { provide: ACTIVITY_REPORT_EMAIL_SENDER, useValue: sendAirsEmail },
    {
      provide: MARKETPLACE_COMMENT_USER_RESOLVER,
      useValue: marketplaceCommentUserResolver,
    },
    MarketplaceExceptionFilter,
    AdminAuthGuard,
    MarketplaceAdminGuard,
  ],
})
export class MarketplaceModule {}
