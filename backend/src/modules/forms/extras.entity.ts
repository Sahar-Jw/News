import { Column, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';

/** Values of the inputs added (Forms settings) to the dashboard's "add / edit" windows, one row per record. */
@Entity('admin_form_values')
export class AdminFormValue {
  @PrimaryColumn({ type: 'varchar', length: 80, primaryKeyConstraintName: 'pk_admin_form_values' })
  slug: string;

  @PrimaryColumn({ name: 'record_id', type: 'varchar', length: 80, primaryKeyConstraintName: 'pk_admin_form_values' })
  recordId: string;

  @Column({ type: 'jsonb', default: () => `'{}'` })
  data: Record<string, any>;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
