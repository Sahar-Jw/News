import { Injectable, Logger } from '@nestjs/common';

/**
 * Sends the news to subscribers who left a WhatsApp number, through the official WhatsApp Business Cloud API (Meta).
 * A business may only START a conversation with an approved message template, so the template must exist in the WhatsApp Business account
 * with two body variables: {{1}} = the news title, {{2}} = the link to the news.
 *
 * Environment variables of the backend (all three are needed, otherwise WhatsApp sending stays off and the numbers are only collected):
 *   WHATSAPP_TOKEN            permanent access token of the WhatsApp Business app
 *   WHATSAPP_PHONE_NUMBER_ID  id of the sending number (from the Meta dashboard, not the phone number itself)
 *   WHATSAPP_TEMPLATE_AR / WHATSAPP_TEMPLATE_EN   template names (default "news_update_ar" / "news_update_en")
 * Optional: WHATSAPP_API_VERSION (default v21.0), WHATSAPP_AUTO_SEND=false to switch sending off.
 */
@Injectable()
export class WhatsappService {
  private readonly logger = new Logger(WhatsappService.name);
  private warned = false;

  get enabled() {
    return process.env.WHATSAPP_AUTO_SEND !== 'false' && !!process.env.WHATSAPP_TOKEN && !!process.env.WHATSAPP_PHONE_NUMBER_ID;
  }

  /** One template message. Never throws: a failed number must not stop the others. */
  async sendNews(phone: string, lang: 'ar' | 'en', title: string, link: string): Promise<boolean> {
    if (!this.enabled) {
      if (!this.warned) {
        this.warned = true;
        this.logger.warn('WhatsApp is not configured (WHATSAPP_TOKEN / WHATSAPP_PHONE_NUMBER_ID): subscribers\' numbers are stored but nothing is sent on WhatsApp');
      }
      return false;
    }
    const name = (lang === 'ar' ? process.env.WHATSAPP_TEMPLATE_AR : process.env.WHATSAPP_TEMPLATE_EN) || `news_update_${lang}`;
    const url = `https://graph.facebook.com/${process.env.WHATSAPP_API_VERSION || 'v21.0'}/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`;
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: phone.replace(/^\+/, ''),
          type: 'template',
          template: {
            name,
            language: { code: lang },
            components: [{ type: 'body', parameters: [{ type: 'text', text: title.replace(/\s+/g, ' ').slice(0, 200) }, { type: 'text', text: link }] }],
          },
        }),
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok) {
        const body = (await res.text().catch(() => '')).slice(0, 300);
        this.logger.warn(`WhatsApp to ***${phone.slice(-4)} failed: ${res.status} ${body}`);
        return false;
      }
      return true;
    } catch (e) {
      this.logger.warn(`WhatsApp to ***${phone.slice(-4)} failed: ${(e as Error).message}`);
      return false;
    }
  }
}
