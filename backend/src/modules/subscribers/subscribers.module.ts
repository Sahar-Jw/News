import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { News } from '../news/news.entity';
import { Subscriber } from './subscriber.entity';
import { NewsletterService } from './newsletter.service';
import { SubscribersController } from './subscribers.controller';
import { SubscribersService } from './subscribers.service';
import { WhatsappService } from './whatsapp.service';

@Module({ imports: [TypeOrmModule.forFeature([Subscriber, News])], controllers: [SubscribersController], providers: [SubscribersService, NewsletterService, WhatsappService], exports: [SubscribersService] })
export class SubscribersModule {}
