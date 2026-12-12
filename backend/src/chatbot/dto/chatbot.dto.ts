import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class SendChatMessageDto {
  @ApiProperty({ example: 'What burgers do you have under 600?' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  message: string;

  @ApiPropertyOptional({ example: 'session-abc-123' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  sessionId?: string;
}
