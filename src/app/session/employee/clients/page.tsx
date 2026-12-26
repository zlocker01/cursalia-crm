import { getLandingId } from '@/data/getLandingId';
import ClientsPageClient from '@/components/clients/clients-page-client';

export const dynamic = 'force-dynamic';

export default async function ClientsPage() {
  const landingId = await getLandingId();

  if (!landingId) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <p className="text-muted-foreground">
          No se pudo cargar la página de alumnos. No se encontró el ID de la
          landing page.
        </p>
      </div>
    );
  }

  return <ClientsPageClient landingId={landingId} showAdvancedMetrics />;
}
