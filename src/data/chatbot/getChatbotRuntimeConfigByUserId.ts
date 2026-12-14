import type {
  ChatbotBusinessData,
  ChatbotRuntimeConfiguration,
} from '@/interfaces/chatbot/ChatbotRuntime';
import { getSupabaseAdmin } from '@/utils/supabase/admin';

// Construye la configuracion que alimenta el flujo del asistente a partir de las
// tablas reales del CRM (no de un "contexto" duplicado):
//   about_sections   -> informacion de la clinica
//   hero_sections    -> imagen principal
//   gallery_items    -> imagenes de galeria
//   services         -> servicios disponibles
//   promotions       -> promociones activas
//   working_hours    -> horario de atencion
//   faq_items        -> preguntas frecuentes
//   contact_sections -> direccion, telefono, correo y redes
// El nombre de la clinica se toma del branding (src/lib/brand.ts), no de users.
export const getChatbotRuntimeConfigByUserId = async (
  userId: string,
): Promise<ChatbotRuntimeConfiguration> => {
  const supabase = await getSupabaseAdmin();

  const [
    aboutResult,
    heroResult,
    galleryResult,
    servicesResult,
    promotionsResult,
    workingHoursResult,
    faqsResult,
    contactResult,
  ] = await Promise.all([
    supabase
      .from('about_sections')
      .select('title, description')
      .eq('user_id', userId)
      .order('id', { ascending: true })
      .limit(1)
      .maybeSingle(),
    supabase
      .from('hero_sections')
      .select('image')
      .eq('user_id', userId)
      .order('id', { ascending: true })
      .limit(1)
      .maybeSingle(),
    supabase
      .from('gallery_items')
      .select('image')
      .eq('user_id', userId)
      .order('id', { ascending: true }),
    supabase
      .from('services')
      // Algunas instalaciones aún no incluyen precio ni duración en servicios.
      .select('title, description, price, duration_minutes, target_audience,image')
      .eq('user_id', userId)
      .order('id', { ascending: true }),
    supabase
      .from('promotions')
      .select('title, description, price, discount_price, duration_minutes, target_audience, valid_until, image')
      .eq('user_id', userId)
      .eq('active', true)
      .order('id', { ascending: true }),
    supabase
      .from('working_hours')
      .select(
        'day_of_week, is_working_day, start_time, end_time, break_start_time, break_end_time',
      )
      .eq('user_id', userId)
      .order('id', { ascending: true }),
    supabase
      .from('faq_items')
      .select('question, answer')
      .eq('user_id', userId)
      .order('id', { ascending: true }),
    supabase
      .from('contact_sections')
      .select('address, phone, email, facebook, instagram, tik_tok')
      .eq('user_id', userId)
      .limit(1)
      .maybeSingle(),
  ]);

  const errors = [
    aboutResult.error,
    heroResult.error,
    galleryResult.error,
    servicesResult.error,
    promotionsResult.error,
    workingHoursResult.error,
    faqsResult.error,
    contactResult.error,
  ].filter(Boolean);

  if (errors.length) {
    console.error(
      'getChatbotRuntimeConfigByUserId errors:',
      errors.map((error) => error?.message).join(' | '),
    );
  }

  const business: ChatbotBusinessData = {
    about: aboutResult.data
      ? {
          title: aboutResult.data.title ?? '',
          description: aboutResult.data.description ?? '',
        }
      : null,
    heroImage: heroResult.data?.image ?? null,
    galleryImages: (galleryResult.data ?? [])
      .map((item) => item.image ?? '')
      .filter(Boolean),
    services: (servicesResult.data ?? []).map((service) => ({
      title: service.title ?? '',
      description: service.description ?? '',
      price: service.price ?? null,
      durationMinutes: service.duration_minutes ?? null,
      image: service.image ?? null,
      targetAudience: service.target_audience ?? '',
    })),
    promotions: (promotionsResult.data ?? []).map((promotion) => ({
      title: promotion.title ?? '',
      description: promotion.description ?? '',
      price: promotion.price ?? null,
      discountPrice: promotion.discount_price ?? null,
      durationMinutes: promotion.duration_minutes ?? null,
      targetAudience: promotion.target_audience ?? '',
      validUntil: promotion.valid_until ?? null,
      image: promotion.image ?? null,
    })),
    workingHours: (workingHoursResult.data ?? []).map((hour) => ({
      dayOfWeek: hour.day_of_week ?? '',
      isWorkingDay: Boolean(hour.is_working_day),
      startTime: hour.start_time ?? null,
      endTime: hour.end_time ?? null,
      breakStartTime: hour.break_start_time ?? null,
      breakEndTime: hour.break_end_time ?? null,
    })),
    faqs: (faqsResult.data ?? []).map((faq) => ({
      question: faq.question ?? '',
      answer: faq.answer ?? '',
    })),
    contact: contactResult.data
      ? {
          address: contactResult.data.address ?? '',
          phone: contactResult.data.phone ?? '',
          email: contactResult.data.email ?? '',
          facebook: contactResult.data.facebook ?? '',
          instagram: contactResult.data.instagram ?? '',
          tikTok: contactResult.data.tik_tok ?? '',
        }
      : null,
  };

  return { business };
};
