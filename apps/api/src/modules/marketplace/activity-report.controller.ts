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
  @ApiOkResponse({ description: 'Activity of the marketplace up to now, with the recent days.' })
  preview(@Query('days') days?: string) {
    return this.service.preview(days);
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
