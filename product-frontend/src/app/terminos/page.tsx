import { getPageMetadata } from '@/common/meta/const/get-metadata';
import LegalPage from '@/modules/legal/components/LegalPage';
import { termsCopy } from '@/modules/legal/i18n/legal.es';

export const metadata = getPageMetadata({
  title: termsCopy.title,
  description: termsCopy.intro,
});

export default function TermsPage() {
  return <LegalPage document={termsCopy} />;
}
