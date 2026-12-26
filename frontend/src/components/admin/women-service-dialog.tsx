'use client';
import { api } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { ServiceDialog, type ServiceValues } from '@/components/admin/services-admin';
import { Item, WomenMembershipData, readMembership } from '@/lib/women-membership';

// the form calls the price levels "feeTiers"; the women's services have always saved them as "fees"
const toValues = ({ feesAr, feesEn, imagePath, formPath, isActive, ...x }: Item): ServiceValues => ({
  ...x, kind: 'membership', feeTiersAr: feesAr, feeTiersEn: feesEn, isActive: isActive !== 'false',
  imageUrl: imagePath ? `/api/files/${imagePath}` : null, formFileUrl: formPath ? `/api/files/${formPath}` : null,
});

/** Add (no `item`) or edit one service of the Women Business Committee: same form without the service-type picker since only membership exists here. */
export function WomenServiceDialog({ item, onClose, onSaved }: { item?: Item; onClose: () => void; onSaved: (d: WomenMembershipData) => void }) {
  const ar = useI18n().lang === 'ar';
  return (
    <ServiceDialog defaultKind="membership" hideKind onClose={onClose} onSaved={() => undefined}
      store={{
        title: item ? (ar ? 'تعديل خدمة للسيدات' : 'Edit a service for women') : ar ? 'إضافة خدمة للسيدات' : 'Add a service for women',
        initial: item ? toValues(item) : undefined,
        save: async (form) => {
          const next = await api<unknown>(item ? `/admin/settings/women-services/${encodeURIComponent(item.id)}` : '/admin/settings/women-services', { method: item ? 'PATCH' : 'POST', form });
          onSaved(readMembership(next));
        },
      }}
    />
  );
}
