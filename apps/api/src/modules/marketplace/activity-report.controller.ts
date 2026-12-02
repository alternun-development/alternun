import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Query,
  Req,
  UseFilters,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiProperty,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import type { FastifyAdminRequest } from '../../common/admin-auth/admin-auth.guard';
import {
  ACTIVITY_REPORT_MAX_RECIPIENTS,
  ACTIVITY_REPORT_PERIODS,
  ActivityReportService,
} from './activity-report.service';
import { ApiErrorDto } from './marketplace.dto';
import { MarketplaceExceptionFilter } from './marketplace.errors';
import { MarketplaceAdminGuard, RequireMarketplacePermission } from './marketplace.guard';

export class SendActivityReportDto {
  @ApiProperty({ required: false, description: 'Limit the report to this enterprise.' })
  @IsOptional()
  @IsUUID('4')
  enterpriseId?: string;

  @ApiProperty({ required: false, description: 'Limit the report to this project.' })
  @IsOptional()
  @IsUUID('4')
  projectId?: string;

  @ApiProperty({ required: false, enum: ACTIVITY_REPORT_PERIODS, default: 30 })
  @IsOptional()
  @IsInt()
  @IsIn(ACTIVITY_REPORT_PERIODS)
  days?: number;

  @ApiProperty({ required: false, type: [String], description: 'Chosen Alternun admins.' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(ACTIVITY_REPORT_MAX_RECIPIENTS)
  @IsString({ each: true })
  @MaxLength(254, { each: true })
  adminEmails?: string[];

  @ApiProperty({ required: false, type: [String], description: 'Other recipients, typed in.' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(ACTIVITY_REPORT_MAX_RECIPIENTS)
  @IsString({ each: true })
  @MaxLength(254, { each: true })
  extraEmails?: string[];
}

export class SendEnterpriseReportDto {
  @ApiProperty({ required: false, enum: ACTIVITY_REPORT_PERIODS, default: 30 })
  @IsOptional()
  @IsInt()
  @IsIn(ACTIVITY_REPORT_PERIODS)
  days?: number;

  @ApiProperty({ type: [String], description: 'Team members chosen and typed emails.' })
  @IsArray()
  @ArrayMaxSize(ACTIVITY_REPORT_MAX_RECIPIENTS)
  @IsString({ each: true })
  @MaxLength(254, { each: true })
  emails!: string[];
}

@ApiTags('admin reports')
@ApiBearerAuth()
@ApiBadRequestResponse({ type: ApiErrorDto })
@ApiUnauthorizedResponse({ type: ApiErrorDto })
@ApiForbiddenResponse({ type: ApiErrorDto })
@Controller({ path: 'admin/reports/activity', version: '1' })
@UseGuards(MarketplaceAdminGuard)
@UseFilters(MarketplaceExceptionFilter)
export class ActivityReportController {
  constructor(private readonly service: ActivityReportService) {}

  @Get()
  @RequireMarketplacePermission('reports:send')
  @ApiOkResponse({
    description:
      'Activity up to now with the recent days: platform, one enterprise or one project.',
  })
  preview(
    @Query('days') days?: string,
    @Query('enterpriseId') enterpriseId?: string,
    @Query('projectId') projectId?: string
  ) {
    return this.service.preview(days, { enterpriseId, projectId });
  }

  @Get('scopes')
  @RequireMarketplacePermission('reports:send')
  @ApiOkResponse({ description: 'Enterprises and projects the report can be limited to.' })
  scopes() {
    return this.service.scopes();
  }

  @Get('recipients')
  @RequireMarketplacePermission('reports:send')
  @ApiOkResponse({ description: 'Active Alternun admins who can receive the report.' })
  recipients() {
    return this.service.recipients();
  }

  @Post('send')
  @HttpCode(200)
  @RequireMarketplacePermission('reports:send')
  @ApiOkResponse({ description: 'Emails the report to each recipient; lists who got it.' })
  send(@Req() request: FastifyAdminRequest, @Body() body: SendActivityReportDto) {
    return this.service.send(request.adminPrincipal!, body, String(request.id ?? ''));
  }
}
