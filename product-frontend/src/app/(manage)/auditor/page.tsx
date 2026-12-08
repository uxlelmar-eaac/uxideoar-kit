import { getPageMetadata } from '@/common/meta/const/get-metadata';
import AuditorLogsPage from '@/modules/auditor/components/AuditorLogsPage';

export const metadata = getPageMetadata({
  title: 'Registros de auditoría',
  description: 'Consulta y filtra los registros de auditoría de la plataforma.',
});

export default function AuditorHomePage() {
  return <AuditorLogsPage />;
}
