import { Module } from '@nestjs/common';
import { FormExtrasController, FormExtrasPublicController } from './extras.controller';
import { AdminFormValue } from './extras.entity';
import { TypeOrmModule } from '@nestjs/typeorm';
import { FilesModule } from '../files/files.module';
import { Get2TradeModule } from '../get2trade/get2trade.module';
import { TrainingModule } from '../training/training.module';
import { FormsAdminController, FormsPublicController } from './forms.controller';
import { FormDefinition, FormSubmission, FormSubmissionFile, FormSubmissionMessage } from './forms.entity';
import { FormsService } from './forms.service';
import { FormsWebhookService } from './forms-webhook.service';

/** Dashboard-managed forms: builder, public submit with files, review / classify / contact, Excel export, retention and signed webhooks. */
@Module({
  imports: [TypeOrmModule.forFeature([FormDefinition, FormSubmission, FormSubmissionFile, FormSubmissionMessage, AdminFormValue]), FilesModule, TrainingModule, Get2TradeModule],
  controllers: [FormsAdminController, FormsPublicController, FormExtrasController, FormExtrasPublicController],
  providers: [FormsService, FormsWebhookService],
  exports: [FormsService],
})
export class FormsModule {}
