import { Body, Controller, Post, Req } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiTooManyRequestsResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import {
  AiAssistExpenseDraftResponseDto,
  AuthenticatedRequest,
  RequireFeature,
  CreateAiAssistExpenseDraftDto,
} from '../common';
import { AiAssistService } from './aiassist.service';

@ApiTags('AI Assist')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'JWT token is missing or invalid.' })
@RequireFeature('aiAssist')
@Controller('aiassist')
export class AiAssistController {
  constructor(private readonly aiAssistService: AiAssistService) {}

  @Post('expense-draft')
  @ApiOperation({
    summary: 'Create a draft expense from assistant text',
    description:
      'Calls OpenRouter with the current user categories, tags, and assistant text, then returns an AI-prepared expense draft.',
  })
  @ApiForbiddenResponse({ description: 'AI Assist is disabled for this account.' })
  @ApiTooManyRequestsResponse({ description: 'Daily AI Assist limit reached.' })
  @ApiCreatedResponse({
    description: 'Expense draft prepared successfully.',
    type: AiAssistExpenseDraftResponseDto,
  })
  createExpenseDraft(
    @Body() createDraftDto: CreateAiAssistExpenseDraftDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.aiAssistService.createExpenseDraft(
      createDraftDto,
      request.user!.sub,
    );
  }
}
