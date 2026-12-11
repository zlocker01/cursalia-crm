import type { ChatbotContext } from '@/interfaces/chatbot/ChatbotContext';
import type {
  ChatbotRuntimeConfiguration,
} from '@/interfaces/chatbot/ChatbotRuntime';
import type { ChatbotRule } from '@/interfaces/chatbot/ChatbotRule';
import { getSupabaseAdmin } from '@/utils/supabase/admin';

export const getChatbotRuntimeConfigByUserId = async (
  userId: string,
): Promise<ChatbotRuntimeConfiguration> => {
  const supabase = await getSupabaseAdmin();

  const [{ data: contextData, error: contextError }, { data: rulesData, error: rulesError }] =
    await Promise.all([
      supabase
        .from('chatbot_context')
        .select(
          `
            business_name,
            business_type,
            services,
            opening_hours,
            contact_info,
            faq
          `,
        )
        .eq('user_id', userId)
        .maybeSingle(),
      supabase
        .from('chatbot_rules')
        .select('id, trigger, response')
        .eq('user_id', userId)
        .order('id', { ascending: true }),
    ]);

  if (contextError) {
    console.error(
      'getChatbotRuntimeConfigByUserId context error:',
      contextError.message,
    );
  }

  if (rulesError) {
    console.error(
      'getChatbotRuntimeConfigByUserId rules error:',
      rulesError.message,
    );
  }

  const context: ChatbotContext | null = contextData
    ? {
        businessName: contextData.business_name ?? '',
        businessType: contextData.business_type ?? '',
        services: contextData.services ?? '',
        openingHours: contextData.opening_hours ?? '',
        contactInfo: contextData.contact_info ?? '',
        faq: contextData.faq ?? '',
      }
    : null;

  const rules: ChatbotRule[] = (rulesData ?? []).map((rule) => ({
    id: Number(rule.id),
    trigger: rule.trigger ?? '',
    response: rule.response ?? '',
  }));

  return {
    context,
    rules,
  };
};
