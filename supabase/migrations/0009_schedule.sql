-- =============================================
-- MIGRACIÓN 0009: Horarios y Días No Laborables
-- =============================================

-- =============================================
-- TABLA: schedule
-- =============================================

CREATE TABLE IF NOT EXISTS public.schedule (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
  day_of_week day_of_week NOT NULL,
  is_working_day BOOLEAN DEFAULT TRUE,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  break_start_time TIME,
  break_end_time TIME,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(user_id, day_of_week)
);

-- Índices para schedule
CREATE INDEX IF NOT EXISTS idx_schedule_user_id ON public.schedule(user_id);
CREATE INDEX IF NOT EXISTS idx_schedule_day_of_week ON public.schedule(day_of_week);

-- Trigger para actualizar updated_at en schedule
CREATE TRIGGER update_schedule_updated_at
  BEFORE UPDATE ON public.schedule
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- =============================================
-- TABLA: non_working_days
-- =============================================

CREATE TABLE IF NOT EXISTS public.non_working_days (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  description TEXT,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(user_id, date)
);

-- Índices para non_working_days
CREATE INDEX IF NOT EXISTS idx_non_working_days_user_id ON public.non_working_days(user_id);
CREATE INDEX IF NOT EXISTS idx_non_working_days_date ON public.non_working_days(date);

-- Trigger para actualizar updated_at en non_working_days
CREATE TRIGGER update_non_working_days_updated_at
  BEFORE UPDATE ON public.non_working_days
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- =============================================
-- RLS POLICIES PARA schedule
-- =============================================

ALTER TABLE public.schedule ENABLE ROW LEVEL SECURITY;

-- Permitir lectura a usuarios autenticados de su propio horario
CREATE POLICY "Users can read their own schedule"
  ON public.schedule
  FOR SELECT
  USING (auth.uid() = user_id);

-- Permitir inserción a usuarios autenticados
CREATE POLICY "Users can insert their own schedule"
  ON public.schedule
  FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- Permitir actualización a usuarios autenticados
CREATE POLICY "Users can update their own schedule"
  ON public.schedule
  FOR UPDATE
  USING (auth.uid() = user_id);

-- Permitir eliminación a usuarios autenticados
CREATE POLICY "Users can delete their own schedule"
  ON public.schedule
  FOR DELETE
  USING (auth.uid() = user_id);

-- =============================================
-- RLS POLICIES PARA non_working_days
-- =============================================

ALTER TABLE public.non_working_days ENABLE ROW LEVEL SECURITY;

-- Permitir lectura a usuarios autenticados de sus propios días no laborables
CREATE POLICY "Users can read their own non working days"
  ON public.non_working_days
  FOR SELECT
  USING (auth.uid() = user_id);

-- Permitir inserción a usuarios autenticados
CREATE POLICY "Users can insert their own non working days"
  ON public.non_working_days
  FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- Permitir actualización a usuarios autenticados
CREATE POLICY "Users can update their own non working days"
  ON public.non_working_days
  FOR UPDATE
  USING (auth.uid() = user_id);

-- Permitir eliminación a usuarios autenticados
CREATE POLICY "Users can delete their own non working days"
  ON public.non_working_days
  FOR DELETE
  USING (auth.uid() = user_id);

-- =============================================
-- FIN MIGRACIÓN 0009
-- =============================================
