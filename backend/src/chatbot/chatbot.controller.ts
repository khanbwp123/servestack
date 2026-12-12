import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ChatbotService } from './chatbot.service';
import { SendChatMessageDto } from './dto/chatbot.dto';
import { OptionalJwtAuthGuard } from '../common/guards/optional-jwt-auth.guard';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';

@ApiTags('In-App Chatbot')
@Controller('chatbot')
export class ChatbotController {
  constructor(private readonly chatbotService: ChatbotService) {}

  @Post('message')
  @ApiBearerAuth()
  @UseGuards(OptionalJwtAuthGuard)
  sendMessage(@Body() dto: SendChatMessageDto, @CurrentUser() user?: AuthUser) {
    return this.chatbotService.handleMessage(dto, user);
  }

  @Get('history/:sessionId')
  getHistory(@Param('sessionId') sessionId: string) {
    return this.chatbotService.getHistory(sessionId);
  }
}
