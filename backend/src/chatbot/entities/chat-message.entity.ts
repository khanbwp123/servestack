import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
} from 'typeorm';

@Entity('chat_messages')
export class ChatMessage {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'session_id', length: 100 })
  sessionId: string;

  @Column({ name: 'user_id', nullable: true })
  userId: number | null;

  @Column({ length: 20 })
  sender: 'user' | 'bot';

  @Column({ type: 'text' })
  message: string;

  @Column({ length: 60, nullable: true })
  intent: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
