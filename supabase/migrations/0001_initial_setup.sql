-- =============================================
-- MIGRACIÓN 0001: Configuración Inicial
-- =============================================

-- Habilitar extensiones necesarias
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

-- =============================================
-- CREAR ENUMS
-- =============================================

-- Enum para estado de citas
CREATE TYPE appointment_status AS ENUM (
  'Confirmada',
  'Cancelada',
  'Proceso',
  'Completada',
  'No asistida'
);

-- Enum para tipos de items de inventario
CREATE TYPE inventory_item_type AS ENUM (
  'consumable',
  'instrument',
  'equipment',
  'medication'
);

-- Enum para estados de items de inventario
CREATE TYPE inventory_item_status AS ENUM (
  'available',
  'out_of_stock',
  'in_use',
  'maintenance',
  'expired'
);

-- Enum para días de la semana
CREATE TYPE day_of_week AS ENUM (
  'Lunes',
  'Martes',
  'Miércoles',
  'Jueves',
  'Viernes',
  'Sábado',
  'Domingo'
);

-- Enum para roles de usuario
CREATE TYPE user_role AS ENUM (
  'admin',
  'employee',
  'user'
);

-- Enum para categorías de galería
CREATE TYPE gallery_category AS ENUM (
  'Antes y después',
  'Instalaciones',
  'Equipo',
  'Tratamientos',
  'Otro'
);

-- =============================================
-- FUNCIÓN PARA ACTUALIZAR updated_at AUTOMÁTICAMENTE
-- =============================================

CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = CURRENT_TIMESTAMP;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- =============================================
-- FIN MIGRACIÓN 0001
-- =============================================
