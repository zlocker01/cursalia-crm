-- =============================================
-- MIGRACIÓN 0012: Funciones RPC para Dashboard
-- =============================================

-- =============================================
-- TABLAS AUXILIARES PARA DASHBOARD
-- =============================================

-- Tabla para estadísticas mensuales de clientes
CREATE TABLE IF NOT EXISTS public.monthly_client_stats (
  id BIGSERIAL PRIMARY KEY,
  period_date DATE NOT NULL,
  new_clients INTEGER DEFAULT 0,
  lost_clients INTEGER DEFAULT 0,
  total_clients INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(period_date)
);

CREATE INDEX IF NOT EXISTS idx_monthly_client_stats_period_date ON public.monthly_client_stats(period_date);

CREATE TRIGGER update_monthly_client_stats_updated_at
  BEFORE UPDATE ON public.monthly_client_stats
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- Tabla para métricas de satisfacción
CREATE TABLE IF NOT EXISTS public.satisfaction_metrics (
  id BIGSERIAL PRIMARY KEY,
  aspect_evaluated TEXT NOT NULL,
  rating_value INTEGER NOT NULL CHECK (rating_value BETWEEN 1 AND 5),
  client_id UUID REFERENCES public.clients(id) ON DELETE SET NULL,
  appointment_id UUID REFERENCES public.appointments(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_satisfaction_metrics_aspect ON public.satisfaction_metrics(aspect_evaluated);
CREATE INDEX IF NOT EXISTS idx_satisfaction_metrics_client_id ON public.satisfaction_metrics(client_id);

-- Tabla para registros financieros
CREATE TABLE IF NOT EXISTS public.financial_records (
  id BIGSERIAL PRIMARY KEY,
  period_date DATE NOT NULL,
  period_type TEXT NOT NULL DEFAULT 'monthly',
  revenue NUMERIC(10, 2) DEFAULT 0,
  expenses NUMERIC(10, 2) DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(period_date, period_type)
);

CREATE INDEX IF NOT EXISTS idx_financial_records_period_date ON public.financial_records(period_date);
CREATE INDEX IF NOT EXISTS idx_financial_records_period_type ON public.financial_records(period_type);

CREATE TRIGGER update_financial_records_updated_at
  BEFORE UPDATE ON public.financial_records
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- =============================================
-- FUNCIONES RPC PARA DASHBOARD
-- =============================================

-- Función: get_service_revenue_data
CREATE OR REPLACE FUNCTION public.get_service_revenue_data()
RETURNS TABLE (name TEXT, value NUMERIC) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    s.title as name,
    COALESCE(SUM(a.price_charged), 0) as value
  FROM public.services s
  LEFT JOIN public.appointments a ON s.id = a.service_id AND a.status = 'Completada'
  GROUP BY s.id, s.title
  ORDER BY value DESC;
END;
$$ LANGUAGE plpgsql STABLE;

-- Función: get_appointments_by_day
CREATE OR REPLACE FUNCTION public.get_appointments_by_day()
RETURNS TABLE (day_name TEXT, appointment_count BIGINT) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    TO_CHAR(start_datetime, 'Dy') as day_name,
    COUNT(*) as appointment_count
  FROM public.appointments
  GROUP BY TO_CHAR(start_datetime, 'Dy'), EXTRACT(DOW FROM start_datetime)
  ORDER BY EXTRACT(DOW FROM start_datetime);
END;
$$ LANGUAGE plpgsql STABLE;

-- Función: get_appointments_by_service
CREATE OR REPLACE FUNCTION public.get_appointments_by_service()
RETURNS TABLE (name TEXT, value BIGINT) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    s.title as name,
    COUNT(a.id) as value
  FROM public.services s
  LEFT JOIN public.appointments a ON s.id = a.service_id
  GROUP BY s.id, s.title
  ORDER BY value DESC;
END;
$$ LANGUAGE plpgsql STABLE;

-- Función: get_appointment_status_data
CREATE OR REPLACE FUNCTION public.get_appointment_status_data()
RETURNS TABLE (status TEXT, count BIGINT) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    status::TEXT,
    COUNT(*) as count
  FROM public.appointments
  WHERE status IN ('Completada', 'Cancelada', 'No asistida')
  GROUP BY status;
END;
$$ LANGUAGE plpgsql STABLE;

-- Función: get_client_growth_data
CREATE OR REPLACE FUNCTION public.get_client_growth_data()
RETURNS TABLE (month TEXT, nuevos INTEGER, perdidos INTEGER, total INTEGER) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    TO_CHAR(period_date, 'Mon') as month,
    new_clients as nuevos,
    lost_clients as perdidos,
    total_clients as total
  FROM public.monthly_client_stats
  ORDER BY period_date
  LIMIT 12;
END;
$$ LANGUAGE plpgsql STABLE;

-- Función: get_client_retention_data
CREATE OR REPLACE FUNCTION public.get_client_retention_data()
RETURNS TABLE (month TEXT, tasa NUMERIC) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    TO_CHAR(period_date, 'Mon') as month,
    90.0 as tasa
  FROM public.monthly_client_stats
  ORDER BY period_date
  LIMIT 6;
END;
$$ LANGUAGE plpgsql STABLE;

-- Función: get_client_satisfaction_data
CREATE OR REPLACE FUNCTION public.get_client_satisfaction_data()
RETURNS TABLE (aspect TEXT, valor NUMERIC, fullMark INTEGER) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    aspect_evaluated as aspect,
    AVG(rating_value) as valor,
    5 as fullMark
  FROM public.satisfaction_metrics
  GROUP BY aspect_evaluated;
END;
$$ LANGUAGE plpgsql STABLE;

-- Función: get_client_sources
CREATE OR REPLACE FUNCTION public.get_client_sources()
RETURNS TABLE (client_source TEXT, client_count BIGINT) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    COALESCE(client_source, 'Desconocido') as client_source,
    COUNT(*) as client_count
  FROM public.clients
  GROUP BY client_source
  ORDER BY client_count DESC;
END;
$$ LANGUAGE plpgsql STABLE;

-- Función: get_client_segmentation_data
CREATE OR REPLACE FUNCTION public.get_client_segmentation_data()
RETURNS TABLE (name TEXT, value BIGINT, color TEXT) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    'Nuevos (0-3 meses)' as name,
    COUNT(*) as value,
    '#8884d8' as color
  FROM public.clients
  WHERE registration_date >= NOW() - INTERVAL '3 months'
  
  UNION ALL
  
  SELECT 
    'Regulares' as name,
    COUNT(*) as value,
    '#82ca9d' as color
  FROM public.clients
  WHERE registration_date < NOW() - INTERVAL '3 months';
END;
$$ LANGUAGE plpgsql STABLE;

-- Función: get_revenue_data
CREATE OR REPLACE FUNCTION public.get_revenue_data(time_range TEXT DEFAULT 'monthly')
RETURNS TABLE (period TEXT, revenue NUMERIC, expenses NUMERIC) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    TO_CHAR(period_date, 'Mon') as period,
    revenue,
    expenses
  FROM public.financial_records
  WHERE period_type = time_range
  ORDER BY period_date
  LIMIT 12;
END;
$$ LANGUAGE plpgsql STABLE;

-- =============================================
-- RLS POLICIES PARA TABLAS AUXILIARES
-- =============================================

ALTER TABLE public.monthly_client_stats ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.satisfaction_metrics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.financial_records ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can read monthly client stats"
  ON public.monthly_client_stats
  FOR SELECT
  USING (auth.uid() IS NOT NULL);

CREATE POLICY "Authenticated users can read satisfaction metrics"
  ON public.satisfaction_metrics
  FOR SELECT
  USING (auth.uid() IS NOT NULL);

CREATE POLICY "Authenticated users can read financial records"
  ON public.financial_records
  FOR SELECT
  USING (auth.uid() IS NOT NULL);

-- =============================================
-- FIN MIGRACIÓN 0012
-- =============================================
