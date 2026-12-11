import { createClient } from "@/utils/supabase/server";
import { getUserId } from "@/data/getUserIdServer";
import type { ChatbotRule } from "@/interfaces/chatbot/ChatbotRule";

export const updateChatbotRule = async (
  rule: Omit<ChatbotRule, "id"> & { id?: number },
): Promise<{ data?: ChatbotRule; error?: string }> => {
  const supabase = await createClient();
  const userId = await getUserId();

  if (!userId) {
    return { error: "Usuario no autenticado" };
  }

  if (rule.id) {
    const { data, error } = await supabase
      .from("chatbot_rules")
      .update({
        trigger: rule.trigger,
        response: rule.response,
      })
      .eq("id", rule.id)
      .eq("user_id", userId)
      .select("id, trigger, response")
      .single();

    if (error) {
      console.error("🚀 ~ updateChatbotRule error:", error.message);
      return { error: error.message };
    }

    return {
      data: {
        id: Number(data.id),
        trigger: data.trigger,
        response: data.response,
      },
    };
  } else {
    const { data, error } = await supabase
      .from("chatbot_rules")
      .insert({
        trigger: rule.trigger,
        response: rule.response,
        user_id: userId,
      })
      .select("id, trigger, response")
      .single();

    if (error) {
      console.error("🚀 ~ insertChatbotRule error:", error.message);
      return { error: error.message };
    }

    return {
      data: {
        id: Number(data.id),
        trigger: data.trigger,
        response: data.response,
      },
    };
  }
};
