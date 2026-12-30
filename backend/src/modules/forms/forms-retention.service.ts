import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, LessThan, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { FileStorageService } from '../files/file-storage.service';
import { FormDefinition, FormSubmission, FormSubmissionFile } from './forms.entity';
import { encryptionEnabled } from './forms-crypto';

/** Deletes requests older than their form's retention period, and says at start whether sensitive answers are encrypted. */
@Injectable()
export class FormsRetentionService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(FormsRetentionService.name);
  private timer?: ReturnType<typeof setInterval>;

  constructor(
    @InjectRepository(FormDefinition) private readonly forms: Repository<FormDefinition>,
    @InjectRepository(FormSubmission) private readonly subs: Repository<FormSubmission>,
    @InjectRepository(FormSubmissionFile) private readonly files: Repository<FormSubmissionFile>,
    private readonly audit: AuditService,
    private readonly storage: FileStorageService,
  ) {}

  onModuleInit() {
    if (encryptionEnabled()) this.logger.log('Forms: sensitive answers are encrypted at rest (FORMS_ENCRYPTION_KEY is set).');
    else this.logger.warn('Forms: FORMS_ENCRYPTION_KEY is not set, so sensitive answers are stored unencrypted. Set it in the backend environment.');
    // retention: expired submissions are removed on start and then every 6 hours
    setTimeout(() => void this.purgeExpired(), 60_000).unref();
    this.timer = setInterval(() => void this.purgeExpired(), 6 * 3600_000);
    this.timer.unref();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  async purgeExpired() {
    try {
      const withRetention = await this.forms.createQueryBuilder('f').where('f.retentionDays IS NOT NULL').getMany();
      for (const f of withRetention) {
        const cutoff = new Date(Date.now() - f.retentionDays! * 86400_000);
        const old = await this.subs.find({ where: { formId: f.id, createdAt: LessThan(cutoff) }, select: { id: true }, take: 1000 });
        if (!old.length) continue;
        const ids = old.map((o) => o.id);
        const files = await this.files.find({ where: { submissionId: In(ids) } });
        await this.subs.delete({ id: In(ids) });
        await this.storage.removeMany(files.map((x) => x.path));
        await this.audit.log({ category: 'forms', action: 'retention.purge', description: `حذف ${ids.length} طلباً تجاوز مدة الاحتفاظ (${f.retentionDays} يوماً) في ${f.slug}`, entityType: 'form_definitions', entityId: f.id });
      }
    } catch (e) {
      this.logger.error(`Retention purge failed: ${(e as Error).message}`);
    }
  }
}
