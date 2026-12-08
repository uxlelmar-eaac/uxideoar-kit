import { getPageMetadata } from '@/common/meta/const/get-metadata';
import LegalPage from '@/modules/legal/components/LegalPage';
import { privacyCopy } from '@/modules/legal/i18n/legal.es';

export const metadata = getPageMetadata({
  title: privacyCopy.title,
  description: privacyCopy.intro,
});

export default function PrivacyPage() {
  return <LegalPage document={privacyCopy} />;
}
